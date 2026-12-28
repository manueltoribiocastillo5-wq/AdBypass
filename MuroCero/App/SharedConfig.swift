import Foundation

/// Constants shared by the containing app and the Safari Web Extension target.
/// If you change the bundle identifiers, update these values, both
/// entitlements files, and the App Group in your developer account.
enum MuroCeroShared {
    static let appGroupID = "group.com.murocero.shared"
    static let extensionBundleID = "com.murocero.app.extension"
    static let plusProductID = "com.murocero.app.plus"
    static let settingsKey = "murocero.settings"
    static let statsKey = "murocero.stats"
    static let plusKey = "murocero.plus"
    static let lastActiveKey = "murocero.lastActive"

    static func defaults() -> UserDefaults {
        UserDefaults(suiteName: appGroupID) ?? .standard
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
