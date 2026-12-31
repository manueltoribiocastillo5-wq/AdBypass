import Foundation
import Network
import NetworkExtension
import Security
#if os(iOS)
import SafariServices
import UIKit
#endif
#if os(macOS)
import AppKit
#endif

/// System-wide AdGuard DNS through the Network Extension framework.
///
/// `NEDNSSettingsManager` installs encrypted DNS-over-HTTPS settings for the
/// whole device. The system shows a single confirmation when the settings are
/// saved for the first time; no profile download or manual install is needed.
///
/// The app also generates an AdGuard DNS `.mobileconfig` profile locally so a
/// single tap can open the system profile installation screen.
enum MuroCeroDNS {
    static let dohServerURL = URL(string: "https://dns.adguard-dns.com/dns-query")!
    static let dotServerURL = "tls://dns.adguard-dns.com"
    static let dnsHost = "dns.adguard-dns.com"
    static let bootstrapServers = ["94.140.14.14", "94.140.15.15"]
    static let profileIdentifier = "com.murocero.app.dns.adguard"
    static let payloadIdentifier = "com.murocero.app.dns.adguard.settings"
    // Fixed UUIDs keep the generated profile identical between builds.
    static let profileUUID = "B1E4D7A2-6C3F-4A58-9D21-0C7F5A2B8E11"
    static let payloadUUID = "5F9C2A74-1D8B-4E63-B0A4-7E2C6D9F1A33"

    /// AdGuard DNS profile generated in-app. Contains the DoH endpoint, the
    /// bootstrap IPv4 servers and the DoT host in the description.
    static func mobileConfigData() -> Data {
        let description = "MuroCero DNS: AdGuard DNS (DoH \(dohServerURL.absoluteString), DoT \(dotServerURL), IPv4 \(bootstrapServers.joined(separator: " / ")))"
        let xml = """
        <?xml version="1.0" encoding="UTF-8"?>
        <!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
        <plist version="1.0">
        <dict>
        \t<key>PayloadContent</key>
        \t<array>
        \t\t<dict>
        \t\t\t<key>DNSSettings</key>
        \t\t\t<dict>
        \t\t\t\t<key>DNSProtocol</key>
        \t\t\t\t<string>HTTPS</string>
        \t\t\t\t<key>ServerURL</key>
        \t\t\t\t<string>\(dohServerURL.absoluteString)</string>
        \t\t\t\t<key>ServerAddresses</key>
        \t\t\t\t<array>
        \t\t\t\t\t<string>\(bootstrapServers[0])</string>
        \t\t\t\t\t<string>\(bootstrapServers[1])</string>
        \t\t\t\t</array>
        \t\t\t</dict>
        \t\t\t<key>PayloadDescription</key>
        \t\t\t<string>AdGuard DNS over HTTPS for the whole device.</string>
        \t\t\t<key>PayloadDisplayName</key>
        \t\t\t<string>AdGuard DNS (\(dnsHost))</string>
        \t\t\t<key>PayloadIdentifier</key>
        \t\t\t<string>\(payloadIdentifier)</string>
        \t\t\t<key>PayloadType</key>
        \t\t\t<string>com.apple.dnsSettings.managed</string>
        \t\t\t<key>PayloadUUID</key>
        \t\t\t<string>\(payloadUUID)</string>
        \t\t\t<key>PayloadVersion</key>
        \t\t\t<integer>1</integer>
        \t\t\t<key>ProhibitDisablement</key>
        \t\t\t<false/>
        \t\t</dict>
        \t</array>
        \t<key>PayloadDescription</key>
        \t<string>\(description)</string>
        \t<key>PayloadDisplayName</key>
        \t<string>MuroCero DNS (AdGuard DNS)</string>
        \t<key>PayloadIdentifier</key>
        \t<string>\(profileIdentifier)</string>
        \t<key>PayloadOrganization</key>
        \t<string>MuroCero</string>
        \t<key>PayloadRemovalDisallowed</key>
        \t<false/>
        \t<key>PayloadType</key>
        \t<string>Configuration</string>
        \t<key>PayloadUUID</key>
        \t<string>\(profileUUID)</string>
        \t<key>PayloadVersion</key>
        \t<integer>1</integer>
        </dict>
        </plist>
        """
        return Data(xml.utf8)
    }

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
            manager.removeFromPreferences { error in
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

/// Tiny loopback-only HTTP server that serves the generated `.mobileconfig`
/// to Safari, so iOS opens the native "profile downloaded" install screen
/// without leaving the app or downloading anything from the network.
final class MuroCeroProfileServer {
    private var listener: NWListener?
    private var connections: [NWConnection] = []
    private let payload: Data
    private let queue = DispatchQueue(label: "com.murocero.profile-server")

    init(payload: Data) {
        self.payload = payload
    }

    func start(completion: @escaping (Result<URL, Error>) -> Void) {
        do {
            let parameters = NWParameters.tcp
            parameters.allowLocalEndpointReuse = true
            parameters.requiredInterfaceType = .loopback
            let listener = try NWListener(using: parameters)
            self.listener = listener
            var reported = false
            let report: (Result<URL, Error>) -> Void = { result in
                if reported { return }
                reported = true
                DispatchQueue.main.async { completion(result) }
            }
            listener.stateUpdateHandler = { [weak self] state in
                switch state {
                case .ready:
                    let port = listener.port?.rawValue ?? 0
                    guard let url = URL(string: "http://127.0.0.1:\(port)/profile.mobileconfig") else {
                        report(.failure(NSError(domain: "com.murocero.profile", code: 1)))
                        return
                    }
                    report(.success(url))
                case .failed(let error):
                    self?.stop()
                    report(.failure(error))
                default:
                    break
                }
            }
            listener.newConnectionHandler = { [weak self] connection in
                self?.accept(connection)
            }
            listener.start(queue: queue)
        } catch {
            completion(.failure(error))
        }
    }

    private func accept(_ connection: NWConnection) {
        connections.append(connection)
        connection.start(queue: queue)
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65_536) { [weak self] _, _, _, _ in
            guard let self else {
                connection.cancel()
                return
            }
            let header = "HTTP/1.1 200 OK\r\n"
                + "Content-Type: application/x-apple-aspen-config\r\n"
                + "Content-Length: \(self.payload.count)\r\n"
                + "Content-Disposition: attachment; filename=\"MuroCero-DNS.mobileconfig\"\r\n"
                + "Cache-Control: no-store\r\n"
                + "Connection: close\r\n\r\n"
            var response = Data(header.utf8)
            response.append(self.payload)
            connection.send(content: response, completion: .contentProcessed { _ in
                connection.cancel()
            })
        }
    }

    func stop() {
        listener?.cancel()
        listener = nil
        for connection in connections { connection.cancel() }
        connections.removeAll()
    }
}
