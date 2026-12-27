import SwiftUI

struct ContentView: View {
    @StateObject private var store = StoreKitManager()
    @StateObject private var bridge = NativeBridge()

    var body: some View {
        WebView(bridge: bridge)
            .ignoresSafeArea()
            .background(Color(red: 0.96, green: 0.96, blue: 0.97))
            .onAppear {
                bridge.attach(store: store)
            }
    }
}
