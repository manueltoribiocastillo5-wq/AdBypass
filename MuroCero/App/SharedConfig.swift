import Foundation

/// Constants shared by the containing app and the six Safari Web Extension
/// targets. If you change the bundle identifiers, update these values, both
/// entitlements files, and the App Group in your developer account.
enum MuroCeroShared {
    static let appGroupID = "group.com.murocero.shared"
    /// Legacy base identifier kept for compatibility. The General extension
    /// uses the first entry of `extensionEntries`.
    static let extensionBundleID = "com.murocero.app.extension"
    static let plusProductID = "com.murocero.app.plus"
    static let settingsKey = "murocero.settings"
    static let statsKey = "murocero.stats"
    static let plusKey = "murocero.plus"
    static let lastActiveKey = "murocero.lastActive"
    static let extensionStatesKey = "murocero.extensionStates"
    static let dnsActiveKey = "murocero.dnsActive"

    struct ExtensionEntry {
        let id: String
        let bundleID: String
        let name: String
    }

    /// One independent Safari extension per filter category, in the same order
    /// shown in the app.
    static let extensionEntries: [ExtensionEntry] = [
        ExtensionEntry(id: "general", bundleID: "com.murocero.app.extension.general", name: "MuroCero General"),
        ExtensionEntry(id: "other", bundleID: "com.murocero.app.extension.other", name: "MuroCero Otros"),
        ExtensionEntry(id: "custom", bundleID: "com.murocero.app.extension.custom", name: "MuroCero Personalizado"),
        ExtensionEntry(id: "privacy", bundleID: "com.murocero.app.extension.privacy", name: "MuroCero Privacidad"),
        ExtensionEntry(id: "social", bundleID: "com.murocero.app.extension.social", name: "MuroCero Redes sociales"),
        ExtensionEntry(id: "security", bundleID: "com.murocero.app.extension.security", name: "MuroCero Seguridad"),
    ]

    static let extensionIDs: [String] = extensionEntries.map(\.id)

    static func defaults() -> UserDefaults {
        UserDefaults(suiteName: appGroupID) ?? .standard
    }

    static func extensionID(forBundleID bundleID: String?) -> String {
        guard let bundleID else { return "" }
        return extensionEntries.first(where: { $0.bundleID == bundleID })?.id ?? ""
    }

    static func statsKey(for categoryID: String) -> String {
        "\(statsKey).\(categoryID)"
    }

    static func lastActiveKey(for categoryID: String) -> String {
        "\(lastActiveKey).\(categoryID)"
    }

    /// True when the stored settings carry a redeemed creator code.
    static func settingsUnlockPlus(_ text: String?) -> Bool {
        guard let text,
              let data = text.data(using: .utf8),
              let object = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            return false
        }
        return object["plusUnlocked"] as? Bool == true
    }

    static func hasSecretPlusUnlock(in defaults: UserDefaults = MuroCeroShared.defaults()) -> Bool {
        settingsUnlockPlus(defaults.string(forKey: settingsKey))
    }
}
