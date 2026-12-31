import Foundation
import WebKit
import SafariServices
import StoreKit
import Darwin

#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// Lightweight system-DNS probe. AdGuard DNS blocks well-known ad hosts and
/// answers with 0.0.0.0 / ::. If the system resolver returns that for any of
/// these hosts, AdGuard DNS is active for the device.
enum MuroCeroDNSProbe {
    static func isAdGuardActive() -> Bool {
        let hosts = ["doubleclick.net", "pagead2.googlesyndication.com", "google-analytics.com"]
        for host in hosts {
            var hints = addrinfo()
            hints.ai_family = AF_UNSPEC
            hints.ai_socktype = SOCK_STREAM
            var result: UnsafeMutablePointer<addrinfo>?
            guard getaddrinfo(host, nil, &hints, &result) == 0, let first = result else { continue }
            defer { freeaddrinfo(first) }
            var pointer: UnsafeMutablePointer<addrinfo>? = first
            while let info = pointer {
                if let address = info.pointee.ai_addr {
                    var buffer = [CChar](repeating: 0, count: Int(NI_MAXHOST))
                    if getnameinfo(address, info.pointee.ai_addrlen, &buffer, socklen_t(buffer.count), nil, 0, NI_NUMERICHOST) == 0 {
                        let ip = String(cString: buffer)
                        if ip == "0.0.0.0" || ip == "127.0.0.1" || ip == "::" || ip == "::1" {
                            return true
                        }
                    }
                }
                pointer = info.pointee.ai_next
            }
        }
        return false
    }
}

/// Receives calls from the web UI and replies through
/// `window.__muroceroNative.receive(id, response)`.
@MainActor
final class NativeBridge: NSObject, ObservableObject, WKScriptMessageHandler {
    private weak var webView: WKWebView?
    private weak var store: StoreKitManager?

    private var dnsActive: Bool?
    private var dnsManaged = false
    private var dnsCheckedAt = Date.distantPast
    private var dnsProbeRunning = false
    private var profileServer: MuroCeroProfileServer?

    func connect(webView: WKWebView) {
        self.webView = webView
    }

    func attach(store: StoreKitManager) {
        self.store = store
        Task { await store.prepare() }
    }

    // MARK: - WKScriptMessageHandler

    nonisolated func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let body = message.body
        Task { @MainActor [weak self] in
            self?.handle(body: body)
        }
    }

    // MARK: - Message handling

    private func handle(body: Any) {
        guard let payload = decodePayload(body) else { return }
        let id = safeIdentifier(payload["id"] as? String)
        let action = payload["action"] as? String ?? ""

        switch action {
        case "getState":
            respondWithState(id: id)
        case "refreshState":
            if let store {
                Task {
                    await store.refreshEntitlements()
                    self.respondWithState(id: id, forceDns: true)
                }
            } else {
                respondWithState(id: id, forceDns: true)
            }
        case "saveSettings":
            saveSettings(from: payload, id: id)
        case "openSafariSettings":
            openSafariSettings(id: id)
        case "enableDns":
            enableDns(id: id)
        case "disableDns":
            disableDns(id: id)
        case "openDnsProfile":
            openDnsProfile(id: id)
        case "purchasePlus":
            purchasePlus(id: id)
        case "restorePurchases":
            restorePurchases(id: id)
        default:
            respond(id: id, ok: false, error: "unknown-action")
        }
    }

    private func decodePayload(_ body: Any) -> [String: Any]? {
        if let dictionary = body as? [String: Any] {
            return dictionary
        }
        if let text = body as? String,
           let data = text.data(using: .utf8),
           let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            return object
        }
        return nil
    }

    private func safeIdentifier(_ value: String?) -> String {
        guard let value, !value.isEmpty, value.range(of: "^[A-Za-z0-9_-]{1,64}$", options: .regularExpression) != nil else {
            return "0"
        }
        return value
    }

    private func saveSettings(from payload: [String: Any], id: String) {
        var settingsString: String?
        if let text = payload["settings"] as? String {
            settingsString = text
        } else if let object = payload["settings"],
                  JSONSerialization.isValidJSONObject(object),
                  let data = try? JSONSerialization.data(withJSONObject: object),
                  let text = String(data: data, encoding: .utf8) {
            settingsString = text
        }

        guard let settingsString,
              settingsString.count <= 200_000,
              let data = settingsString.data(using: .utf8),
              (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else {
            respond(id: id, ok: false, error: "invalid-settings")
            return
        }

        let defaults = MuroCeroShared.defaults()
        defaults.set(settingsString, forKey: MuroCeroShared.settingsKey)
        if MuroCeroShared.settingsUnlockPlus(settingsString) {
            defaults.set(true, forKey: MuroCeroShared.plusKey)
            store?.unlockSecretPlus()
        }
        respondWithState(id: id)
    }

    private func purchasePlus(id: String) {
        guard let store else {
            respond(id: id, ok: false, error: "store-not-ready")
            return
        }
        Task {
            let outcome = await store.purchase()
            var extra: [String: Any] = ["cancelled": outcome.cancelled]
            if let error = outcome.error { extra["error"] = error }
            self.respondWithState(id: id, ok: outcome.ok, extra: extra)
        }
    }

    private func restorePurchases(id: String) {
        guard let store else {
            respond(id: id, ok: false, error: "store-not-ready")
            return
        }
        Task {
            let outcome = await store.restorePurchases()
            self.respondWithState(id: id, ok: outcome.ok, extra: outcome.error.map { ["error": $0] } ?? [:])
        }
    }

    private func openSafariSettings(id: String) {
        let identifier = MuroCeroShared.extensionEntries.first?.bundleID ?? MuroCeroShared.extensionBundleID
        #if os(macOS)
        SFSafariApplication.showPreferencesForExtension(withIdentifier: identifier) { [weak self] error in
            Task { @MainActor in
                if let error {
                    self?.respond(id: id, ok: false, error: error.localizedDescription)
                } else {
                    self?.respondWithState(id: id)
                }
            }
        }
        #else
        // iOS has no public deep link to Safari's extension pane. Open this
        // app's Settings page; the tutorial shows the exact path
        // (Ajustes → Apps → Safari → Extensiones).
        _ = identifier
        openAppSettingsFallback(id: id, message: nil)
        #endif
    }

    /// Enable AdGuard DNS (DoH) system-wide through the integrated Network
    /// Extension. The system shows one confirmation prompt.
    private func enableDns(id: String) {
        MuroCeroDNS.enable { [weak self] result in
            Task { @MainActor in
                guard let self else { return }
                switch result {
                case .success:
                    self.dnsManaged = true
                    self.respondWithState(id: id, extra: ["dnsManaged": true], forceDns: true)
                case .failure:
                    self.respond(id: id, ok: false, error: "dns-enable-failed")
                }
            }
        }
    }

    private func disableDns(id: String) {
        MuroCeroDNS.disable { [weak self] result in
            Task { @MainActor in
                guard let self else { return }
                switch result {
                case .success:
                    self.dnsManaged = false
                    self.respondWithState(id: id, extra: ["dnsManaged": false], forceDns: true)
                case .failure:
                    self.respond(id: id, ok: false, error: "dns-disable-failed")
                }
            }
        }
    }

    /// Generate the AdGuard DNS `.mobileconfig` in-app and open the system
    /// profile installation screen. Nothing is downloaded from the network.
    private func openDnsProfile(id: String) {
        let data = MuroCeroDNS.mobileConfigData()
        #if os(macOS)
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("MuroCero-DNS.mobileconfig")
        do {
            try data.write(to: url, options: .atomic)
        } catch {
            respond(id: id, ok: false, error: "profile-write-failed")
            return
        }
        if NSWorkspace.shared.open(url) {
            respond(id: id, ok: true, payload: ["profileOpened": true])
        } else {
            respond(id: id, ok: false, error: "profile-open-failed")
        }
        #else
        profileServer?.stop()
        let server = MuroCeroProfileServer(payload: data)
        profileServer = server
        server.start { [weak self] result in
            Task { @MainActor in
                guard let self else { return }
                switch result {
                case .success(let url):
                    self.presentProfileInSafari(url)
                    self.respond(id: id, ok: true, payload: ["profileOpened": true])
                    // Keep the loopback server alive while the install screen is open.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 180) { [weak self] in
                        Task { @MainActor in
                            self?.profileServer?.stop()
                            self?.profileServer = nil
                        }
                    }
                case .failure:
                    server.stop()
                    self.profileServer = nil
                    self.respond(id: id, ok: false, error: "profile-open-failed")
                }
            }
        }
        #endif
    }

    #if os(iOS)
    /// Safari shows the native "profile downloaded" prompt for the loopback
    /// `.mobileconfig` URL and then opens Settings' install screen.
    private func presentProfileInSafari(_ url: URL) {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        guard let window = scenes.flatMap(\.windows).first(where: { $0.isKeyWindow }) ?? scenes.flatMap(\.windows).first,
              var top = window.rootViewController else { return }
        while let presented = top.presentedViewController {
            top = presented
        }
        let controller = SFSafariViewController(url: url)
        top.present(controller, animated: true)
    }
    #endif

    #if os(iOS)
    /// On iOS versions before 26.2 there is no public deep link to Safari's
    /// extension pane. Open this app's Settings page and let the tutorial show
    /// the exact path (Settings → Apps → Safari → Extensions).
    private func openAppSettingsFallback(id: String, message: String?) {
        guard let url = URL(string: UIApplication.openSettingsURLString) else {
            respond(id: id, ok: false, error: message ?? "settings-unavailable")
            return
        }
        UIApplication.shared.open(url, options: [:]) { [weak self] opened in
            Task { @MainActor in
                if opened {
                    self?.respondWithState(id: id, extra: ["fallback": true])
                } else {
                    self?.respond(id: id, ok: false, error: message ?? "settings-unavailable")
                }
            }
        }
    }
    #endif

    // MARK: - State

    private func respondWithState(id: String, ok: Bool = true, extra: [String: Any] = [:], forceDns: Bool = false) {
        #if os(macOS)
        fetchMacExtensionStates { [weak self] states in
            Task { @MainActor in
                self?.finishState(id: id, ok: ok, extra: extra, states: states, forceDns: forceDns)
            }
        }
        #else
        finishState(id: id, ok: ok, extra: extra, states: iosExtensionStates(), forceDns: forceDns)
        #endif
    }

    private func finishState(id: String, ok: Bool, extra: [String: Any], states: [String: Any], forceDns: Bool) {
        withDnsStatus(force: forceDns) { [weak self] dns in
            Task { @MainActor in
                guard let self else { return }
                let defaults = MuroCeroShared.defaults()
                if let data = try? JSONSerialization.data(withJSONObject: states),
                   let text = String(data: data, encoding: .utf8) {
                    defaults.set(text, forKey: MuroCeroShared.extensionStatesKey)
                }
                if let dns {
                    defaults.set(dns, forKey: MuroCeroShared.dnsActiveKey)
                }
                var payload = self.statePayload(extensions: states, dnsActive: dns, dnsManaged: self.dnsManaged)
                for (key, value) in extra { payload[key] = value }
                self.respond(id: id, ok: ok, payload: payload)
            }
        }
    }

    #if os(macOS)
    private func fetchMacExtensionStates(completion: @escaping ([String: Any]) -> Void) {
        let group = DispatchGroup()
        let lock = NSLock()
        var result: [String: Any] = [:]
        for entry in MuroCeroShared.extensionEntries {
            group.enter()
            SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: entry.bundleID) { state, _ in
                lock.lock()
                result[entry.id] = state.map { $0.isEnabled } ?? NSNull()
                lock.unlock()
                group.leave()
            }
        }
        group.notify(queue: .main) {
            completion(result)
        }
    }
    #else
    private func iosExtensionStates() -> [String: Any] {
        let defaults = MuroCeroShared.defaults()
        let now = Date().timeIntervalSince1970
        // No public API exposes Safari's extension switches on iOS. Each
        // extension writes a heartbeat while Safari runs it; no recent beat
        // means it is off or not running, so the app warns instead of claiming
        // protection is on.
        let window: TimeInterval = 600
        var result: [String: Any] = [:]
        for entry in MuroCeroShared.extensionEntries {
            let stamp = defaults.double(forKey: MuroCeroShared.lastActiveKey(for: entry.id))
            result[entry.id] = stamp > 0 && now - stamp < window
        }
        return result
    }
    #endif

    private func withDnsStatus(force: Bool = false, completion: @escaping (Bool?) -> Void) {
        if !force, dnsActive != nil, Date().timeIntervalSince(dnsCheckedAt) < 30 {
            completion(dnsActive)
            return
        }
        if dnsProbeRunning {
            completion(dnsActive)
            return
        }
        dnsProbeRunning = true
        // The managed Network Extension configuration is authoritative. If it
        // is off, fall back to the resolver probe so a DNS profile installed
        // by the user is still detected.
        MuroCeroDNS.isManagedEnabled { [weak self] managed in
            guard let self else { return }
            if managed {
                DispatchQueue.main.async {
                    self.dnsProbeRunning = false
                    self.dnsManaged = true
                    self.dnsActive = true
                    self.dnsCheckedAt = Date()
                    completion(true)
                }
                return
            }
            DispatchQueue.global(qos: .utility).async {
                let detected = MuroCeroDNSProbe.isAdGuardActive()
                DispatchQueue.main.async { [weak self] in
                    guard let self else { return }
                    self.dnsProbeRunning = false
                    self.dnsManaged = false
                    self.dnsActive = detected
                    self.dnsCheckedAt = Date()
                    completion(detected)
                }
            }
        }
    }

    private func statePayload(extensions: [String: Any], dnsActive: Bool?, dnsManaged: Bool) -> [String: Any] {
        let defaults = MuroCeroShared.defaults()
        let isPlus = (store?.isPlus ?? defaults.bool(forKey: MuroCeroShared.plusKey)) || MuroCeroShared.hasSecretPlusUnlock(in: defaults)
        let product = store?.product

        // Overall state is true only when every category is on.
        var allEnabled = true
        for entry in MuroCeroShared.extensionEntries {
            if (extensions[entry.id] as? Bool) != true {
                allEnabled = false
                break
            }
        }

        var payload: [String: Any] = [
            "isPlus": isPlus,
            "productAvailable": product != nil,
            "productPrice": product?.displayPrice ?? "",
            "settings": defaults.string(forKey: MuroCeroShared.settingsKey) ?? "",
            "stats": aggregatedStats(defaults: defaults),
            "platform": platformName,
            "fallback": false,
            "extensionLastActive": defaults.double(forKey: MuroCeroShared.lastActiveKey),
            "extensions": extensions,
            "extensionEnabled": allEnabled,
            "dnsManaged": dnsManaged,
        ]
        if let dnsActive {
            payload["dnsActive"] = dnsActive
        } else {
            payload["dnsActive"] = NSNull()
        }
        return payload
    }

    private func aggregatedStats(defaults: UserDefaults) -> [String: Any] {
        var totals: [String: Int] = [:]
        var passthrough: [String: Any] = [:]
        var foundAny = false
        let maxKeys = Set(["lastMatchedAt", "updatedAt"])
        for entry in MuroCeroShared.extensionEntries {
            guard let stats = decodeJSONObject(defaults.string(forKey: MuroCeroShared.statsKey(for: entry.id))) else { continue }
            foundAny = true
            for (key, value) in stats {
                if let number = value as? NSNumber {
                    let intValue = number.intValue
                    if maxKeys.contains(key) {
                        totals[key] = max(totals[key] ?? 0, intValue)
                    } else {
                        totals[key] = (totals[key] ?? 0) + intValue
                    }
                } else {
                    passthrough[key] = value
                }
            }
        }
        if !foundAny, let legacy = decodeJSONObject(defaults.string(forKey: MuroCeroShared.statsKey)) {
            return legacy
        }
        var result = passthrough
        for (key, value) in totals { result[key] = value }
        return result
    }

    private func decodeJSONObject(_ text: String?) -> [String: Any]? {
        guard let text, let data = text.data(using: .utf8) else { return nil }
        return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    private var platformName: String {
        #if os(macOS)
        return "macOS"
        #else
        return "iOS"
        #endif
    }

    // MARK: - JavaScript reply

    private func respond(id: String, ok: Bool, payload: [String: Any] = [:], error: String? = nil) {
        var response = payload
        response["ok"] = ok
        if let error { response["error"] = error }

        guard JSONSerialization.isValidJSONObject(response),
              let data = try? JSONSerialization.data(withJSONObject: response),
              let rawJSON = String(data: data, encoding: .utf8) else {
            return
        }
        let json = rawJSON
            .replacingOccurrences(of: "\u{2028}", with: "\\u2028")
            .replacingOccurrences(of: "\u{2029}", with: "\\u2029")
        let script = "window.__muroceroNative && window.__muroceroNative.receive('\(safeIdentifier(id))', \(json));"
        webView?.evaluateJavaScript(script, completionHandler: nil)
    }
}
