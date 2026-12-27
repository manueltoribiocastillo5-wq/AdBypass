import SwiftUI

@main
struct MuroCeroApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
        #if os(macOS)
        .windowStyle(.hiddenTitleBar)
        .defaultSize(width: 1120, height: 840)
        .commands {
            CommandGroup(replacing: .newItem) {}
        }
        #endif
    }
}
