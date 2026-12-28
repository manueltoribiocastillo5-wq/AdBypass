import Foundation
import WebKit
import SafariServices
import StoreKit

#if os(macOS)
import AppKit
#else
import UIKit
#endif

/// Receives calls from the web UI and replies through
/// `window.__muroceroNative.receive(id, response)`.
@MainActor
final class NativeBridge: NSObject, ObservableObject, WKScriptMessageHandler {
    private weak var webView: WKWebView?
    private weak var store: StoreKitManager?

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
                    self.respondWithState(id: id)
                }
            } else {
                respondWithState(id: id)
            }
        case "saveSettings":
            saveSettings(from: payload, id: id)
        case "openSafariSettings":
            openSafariSettings(id: id)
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
        #if os(macOS)
        SFSafariApplication.showPreferencesForExtension(withIdentifier: MuroCeroShared.extensionBundleID) { [weak self] error in
            Task { @MainActor in
                if let error {
                    self?.respond(id: id, ok: false, error: error.localizedDescription)
                } else {
                    self?.respondWithState(id: id)
                }
            }
        }
        #else
        if #available(iOS 26.2, *) {
            SFSafariSettings.openExtensionsSettings(forIdentifiers: [MuroCeroShared.extensionBundleID]) { [weak self] error in
                Task { @MainActor in
                    if let error {
                        self?.openAppSettingsFallback(id: id, message: error.localizedDescription)
                    } else {
                        self?.respondWithState(id: id)
                    }
                }
            }
        } else {
            openAppSettingsFallback(id: id, message: nil)
        }
        #endif
    }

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

    private func respondWithState(id: String, ok: Bool = true, extra: [String: Any] = [:]) {
        #if os(macOS)
        SFSafariExtensionManager.getStateOfSafariExtension(withIdentifier: MuroCeroShared.extensionBundleID) { [weak self] state, _ in
            Task { @MainActor in
                var payload = self?.statePayload(extensionEnabled: state?.isEnabled) ?? [:]
                for (key, value) in extra { payload[key] = value }
                self?.respond(id: id, ok: ok, payload: payload)
            }
        }
        #else
        // iOS has no public API for the Safari extension state. The extension
        // writes a heartbeat into the shared App Group each time it runs, so
        // the app can show real activity instead of a fixed label.
        let defaults = MuroCeroShared.defaults()
        let lastActive = defaults.double(forKey: MuroCeroShared.lastActiveKey)
        let recent = lastActive > 0 && Date().timeIntervalSince1970 - lastActive < 86_400
        var payload = statePayload(extensionEnabled: recent)
        payload["extensionLastActive"] = lastActive
        for (key, value) in extra { payload[key] = value }
        respond(id: id, ok: ok, payload: payload)
        #endif
    }

    private func statePayload(extensionEnabled: Bool?) -> [String: Any] {
        let defaults = MuroCeroShared.defaults()
        let isPlus = (store?.isPlus ?? defaults.bool(forKey: MuroCeroShared.plusKey)) || MuroCeroShared.hasSecretPlusUnlock(in: defaults)
        let product = store?.product

        var payload: [String: Any] = [
            "isPlus": isPlus,
            "productAvailable": product != nil,
            "productPrice": product?.displayPrice ?? "",
            "settings": defaults.string(forKey: MuroCeroShared.settingsKey) ?? "",
            "stats": decodeJSONObject(defaults.string(forKey: MuroCeroShared.statsKey)) ?? [:],
            "platform": platformName,
            "fallback": false,
            "extensionLastActive": defaults.double(forKey: MuroCeroShared.lastActiveKey),
        ]
        if let extensionEnabled {
            payload["extensionEnabled"] = extensionEnabled
        } else {
            payload["extensionEnabled"] = NSNull()
        }
        return payload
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
