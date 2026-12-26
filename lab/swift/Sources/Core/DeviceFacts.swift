import UIKit

@MainActor
enum DeviceFacts {
    static var isSimulator: Bool {
        #if targetEnvironment(simulator)
        return true
        #else
        return false
        #endif
    }

    /// "iPhone 18 Pro" on a simulator, the machine name such as "iPhone19,1" on a phone.
    static var device: String {
        if let name = ProcessInfo.processInfo.environment["SIMULATOR_DEVICE_NAME"] { return name }
        var facts = utsname()
        uname(&facts)
        let capacity = MemoryLayout.size(ofValue: facts.machine)
        let machine: String = withUnsafePointer(to: &facts.machine) { pointer in
            pointer.withMemoryRebound(to: CChar.self, capacity: capacity) { String(cString: $0) }
        }
        return machine.isEmpty ? UIDevice.current.model : machine
    }

    static var screen: ScreenFacts {
        let main = UIScreen.main
        return ScreenFacts(width: Double(main.bounds.width), height: Double(main.bounds.height),
                           dpr: Double(main.scale), hz: Double(main.maximumFramesPerSecond))
    }

    static var framework: String {
        let sdk = (Bundle.main.object(forInfoDictionaryKey: "DTPlatformVersion") as? String) ?? ""
        return sdk.isEmpty ? "SwiftUI and UIKit" : "SwiftUI and UIKit, iOS SDK \(sdk)"
    }

    static var mode: String {
        #if DEBUG
        return "debug"
        #else
        return "release"
        #endif
    }

    static func newRun() -> LabRun {
        let now = Date()
        let format = DateFormatter()
        format.locale = Locale(identifier: "en_US_POSIX")
        format.timeZone = TimeZone(identifier: "UTC")
        format.dateFormat = "yyyyMMdd-HHmmss"
        let tail = String(format: "%04x", Int.random(in: 0..<65536))
        return LabRun(run: "swift-\(format.string(from: now))-\(tail)", framework: framework, mode: mode,
                      os: UIDevice.current.systemVersion, device: device, simulator: isSimulator, screen: screen,
                      started: ISO8601DateFormatter().string(from: now))
    }

    static var window: UIWindow? {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        for scene in scenes {
            if let key = scene.windows.first(where: { $0.isKeyWindow }) { return key }
        }
        return scenes.first?.windows.first
    }
}
