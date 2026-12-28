import SwiftUI
import WebKit

/// Hosts the app's bundled web UI (the same design that can be previewed in a
/// browser) inside a WKWebView. Native actions are exposed through the
/// `murocero` script message handler.
struct WebView: View {
    let bridge: NativeBridge

    var body: some View {
        WebViewRepresentable(bridge: bridge)
    }
}

enum WebViewFactory {
    @MainActor
    static func make(bridge: NativeBridge) -> WKWebView {
        let controller = WKUserContentController()
        controller.add(bridge, name: "murocero")

        let configuration = WKWebViewConfiguration()
        configuration.userContentController = controller
        configuration.websiteDataStore = .default()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true

        let webView = WKWebView(frame: .zero, configuration: configuration)
        webView.allowsBackForwardNavigationGestures = false

        #if os(macOS)
        webView.underPageBackgroundColor = .clear
        #else
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.keyboardDismissMode = .interactive
        // The app's UI must never shrink into a "desktop layout" from an
        // accidental pinch: the bundled page is fixed at device width.
        webView.scrollView.minimumZoomScale = 1
        webView.scrollView.maximumZoomScale = 1
        webView.scrollView.bouncesZoom = false
        // The page handles the Dynamic Island and home indicator with CSS
        // safe-area insets; no extra automatic inset that shifts sheets.
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        #endif

        bridge.connect(webView: webView)
        loadUI(in: webView)
        return webView
    }

    @MainActor
    private static func loadUI(in webView: WKWebView) {
        if let indexURL = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "WebUI") {
            webView.loadFileURL(indexURL, allowingReadAccessTo: indexURL.deletingLastPathComponent())
            return
        }

        // A missing folder reference is a packaging error, but never leave the
        // window blank without an explanation.
        let fallback = """
        <!doctype html><html lang="es"><meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <body style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;padding:32px;background:#f5f5f7;color:#1d1d1f">
        <h1>MuroCero</h1>
        <p>No se encontró la interfaz web en el paquete de la app. Revisa que la carpeta <strong>WebUI</strong> esté en la fase de recursos del target MuroCero.</p>
        </body></html>
        """
        webView.loadHTMLString(fallback, baseURL: nil)
    }
}

#if os(macOS)
struct WebViewRepresentable: NSViewRepresentable {
    let bridge: NativeBridge

    func makeNSView(context: Context) -> WKWebView {
        WebViewFactory.make(bridge: bridge)
    }

    func updateNSView(_ nsView: WKWebView, context: Context) {}
}
#else
struct WebViewRepresentable: UIViewRepresentable {
    let bridge: NativeBridge

    func makeUIView(context: Context) -> WKWebView {
        WebViewFactory.make(bridge: bridge)
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
#endif
