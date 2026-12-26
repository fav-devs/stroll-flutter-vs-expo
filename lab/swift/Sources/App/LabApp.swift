import SwiftUI

@main
struct LabApp: App {
    var body: some Scene {
        WindowGroup {
            HomeView()
                .tint(Color(uiColor: Look.accent))
                .onAppear {
                    Task { @MainActor in
                        await nextFrame()
                        await Runner.shared.firstFrame()
                    }
                }
        }
    }
}
