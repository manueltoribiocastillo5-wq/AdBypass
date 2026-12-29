import Foundation
import SafariServices

/// Native side of the Safari Web Extension's runtime messaging.
///
/// Each of the six extension targets compiles this file. The background worker
/// calls `getConfig` to learn about settings and the Plus entitlement written by
/// the app, `saveSettings` when the popup changes a toggle, and `syncStats`
/// periodically with anonymous on-device counters. The data is stored in the
/// shared App Group container.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let message = (item?.userInfo?[SFExtensionMessageKey] as? [String: Any]) ?? [:]
        let response = handle(message)

        let responseItem = NSExtensionItem()
        responseItem.userInfo = [SFExtensionMessageKey: response]
        context.completeRequest(returningItems: [responseItem], completionHandler: nil)
    }

    private func handle(_ message: [String: Any]) -> [String: Any] {
        let defaults = MuroCeroShared.defaults()
        let type = message["type"] as? String ?? ""
        let categoryID = MuroCeroShared.extensionID(forBundleID: Bundle.main.bundleIdentifier)
        // Any message proves this extension is alive in Safari. The app reads
        // the stamp for each category to warn when one sits at "No".
        let now = Date().timeIntervalSince1970
        if !categoryID.isEmpty {
            defaults.set(now, forKey: MuroCeroShared.lastActiveKey(for: categoryID))
        }
        defaults.set(now, forKey: MuroCeroShared.lastActiveKey)

        switch type {
        case "getConfig":
            let sharedStates = defaults.string(forKey: MuroCeroShared.extensionStatesKey) ?? ""
            var response: [String: Any] = [
                "ok": true,
                "plusActive": defaults.bool(forKey: MuroCeroShared.plusKey) || MuroCeroShared.hasSecretPlusUnlock(in: defaults),
                "settings": defaults.string(forKey: MuroCeroShared.settingsKey) ?? "",
                "extensionStates": sharedStates,
                "extensionCategory": categoryID,
                "lastActive": defaults.double(forKey: MuroCeroShared.lastActiveKey),
            ]
            if defaults.object(forKey: MuroCeroShared.dnsActiveKey) != nil {
                response["dnsActive"] = defaults.bool(forKey: MuroCeroShared.dnsActiveKey)
            }
            return response

        case "saveSettings":
            if let settings = validJSONString(message["settings"], limit: 200_000) {
                defaults.set(settings, forKey: MuroCeroShared.settingsKey)
                if MuroCeroShared.settingsUnlockPlus(settings) {
                    defaults.set(true, forKey: MuroCeroShared.plusKey)
                }
                return ["ok": true]
            }
            return ["ok": false, "error": "invalid-settings"]

        case "syncStats":
            if let stats = validJSONString(message["stats"], limit: 100_000) {
                let key = categoryID.isEmpty ? MuroCeroShared.statsKey : MuroCeroShared.statsKey(for: categoryID)
                defaults.set(stats, forKey: key)
                return ["ok": true]
            }
            return ["ok": false, "error": "invalid-stats"]

        case "heartbeat":
            return ["ok": true]

        default:
            return ["ok": false, "error": "unknown-message"]
        }
    }

    private func validJSONString(_ value: Any?, limit: Int) -> String? {
        guard let text = value as? String, text.count <= limit else { return nil }
        guard let data = text.data(using: .utf8),
              (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else {
            return nil
        }
        return text
    }
}
