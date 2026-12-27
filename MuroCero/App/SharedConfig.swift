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

    static func defaults() -> UserDefaults {
        UserDefaults(suiteName: appGroupID) ?? .standard
    }
}
