import Foundation
import NetworkExtension

/// System-wide AdGuard DNS through the Network Extension framework.
///
/// `NEDNSSettingsManager` installs encrypted DNS-over-HTTPS settings for the
/// whole device. The system shows a single confirmation when the settings are
/// saved for the first time; no profile download or manual install is needed.
enum MuroCeroDNS {
    static let dohServerURL = URL(string: "https://dns.adguard-dns.com/dns-query")!
    static let bootstrapServers = ["94.140.14.14", "94.140.15.15"]

    /// True when the DNS configuration managed by MuroCero is enabled.
    static func isManagedEnabled(completion: @escaping (Bool) -> Void) {
        let manager = NEDNSSettingsManager.shared()
        manager.loadFromPreferences { error in
            DispatchQueue.main.async {
                guard error == nil else {
                    completion(false)
                    return
                }
                completion(manager.isEnabled)
            }
        }
    }

    /// Enable AdGuard DNS (DoH) system-wide. Calls completion on the main queue.
    static func enable(completion: @escaping (Result<Void, Error>) -> Void) {
        let manager = NEDNSSettingsManager.shared()
        manager.loadFromPreferences { error in
            if let error {
                DispatchQueue.main.async { completion(.failure(error)) }
                return
            }
            let settings = NEDNSOverHTTPSSettings(servers: bootstrapServers)
            settings.serverURL = dohServerURL
            manager.dnsSettings = settings
            manager.isEnabled = true
            manager.saveToPreferences { error in
                DispatchQueue.main.async {
                    if let error {
                        completion(.failure(error))
                    } else {
                        completion(.success(()))
                    }
                }
            }
        }
    }

    /// Disable the DNS configuration managed by MuroCero.
    static func disable(completion: @escaping (Result<Void, Error>) -> Void) {
        let manager = NEDNSSettingsManager.shared()
        manager.loadFromPreferences { error in
            if let error {
                DispatchQueue.main.async { completion(.failure(error)) }
                return
            }
            manager.isEnabled = false
            manager.saveToPreferences { error in
                DispatchQueue.main.async {
                    if let error {
                        completion(.failure(error))
                    } else {
                        completion(.success(()))
                    }
                }
            }
        }
    }
}
