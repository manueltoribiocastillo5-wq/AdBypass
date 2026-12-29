import NetworkExtension

/// DNS Proxy Provider extension required by NEDNSSettingsManager.
///
/// The system resolver performs the encrypted DNS-over-HTTPS queries to the
/// server URL configured by the app. This provider exists so the Network
/// Extension framework can install and manage those DNS settings; it does not
/// proxy plain DNS flows, so any unexpected flow is declined.
@objc(DNSProxyProvider)
final class DNSProxyProvider: NEDNSProxyProvider {
    override func startProxy(options: [String: Any]? = nil, completionHandler: @escaping (Error?) -> Void) {
        completionHandler(nil)
    }

    override func stopProxy(with reason: NEProviderStopReason, completionHandler: @escaping () -> Void) {
        completionHandler()
    }

    override func handleNewFlow(_ flow: NEAppProxyFlow) -> Bool {
        false
    }
}
