import CoreLocation
import CoreMotion
import LocalAuthentication
import SwiftUI
import UIKit
import UserNotifications

@MainActor
enum SystemTests {
    static func clip(_ c: Ctx) async throws {
        c.note("UIPasteboard")
        let text = "lab \(Int.random(in: 100_000...999_999))"
        UIPasteboard.general.string = text
        let same = UIPasteboard.general.string == text
        c.metric("ok", same ? 1 : 0)
        if !same { throw Stop.fail("another text came back") }
    }

    static func info(_ c: Ctx) async throws {
        let screen = DeviceFacts.screen
        let insets = c.page.view.window?.safeAreaInsets ?? .zero
        let facts: [(String, String?)] = [
            ("Model", DeviceFacts.device),
            ("System", UIDevice.current.systemName + " " + UIDevice.current.systemVersion),
            ("Screen", "\(Int(screen.width)) × \(Int(screen.height)) points"),
            ("Scale", "\(Int(screen.dpr))"),
            ("Refresh rate", "\(Int(screen.hz)) Hz"),
            ("Safe areas", "top \(Int(insets.top)), bottom \(Int(insets.bottom))"),
            ("Low power mode", ProcessInfo.processInfo.isLowPowerModeEnabled ? "on" : "off"),
            ("Reduce motion", UIAccessibility.isReduceMotionEnabled ? "on" : "off"),
        ]
        c.metric("known", Double(facts.filter { !($0.1 ?? "").isEmpty }.count))
        c.note(facts.map { "\($0.0): \($0.1 ?? "unknown")" }.joined(separator: "; "))
        c.show(FactsView(facts: facts.map { FactsView.Fact(id: $0.0, value: $0.1 ?? "unknown") }))
        await c.settle()
    }

    // MARK: By hand

    static func notify(_ c: Ctx) async throws {
        c.note("UNUserNotificationCenter")
        c.show(OneButton(title: "Send one in 3 seconds", hint: "Leave the app after pressing, to see it arrive.") {
            let center = UNUserNotificationCenter.current()
            guard (try? await center.requestAuthorization(options: [.alert, .sound])) == true else {
                c.status = "skip"
                c.reason = "notifications were not allowed"
                return "Not allowed"
            }
            let content = UNMutableNotificationContent()
            content.title = "Lab Swift"
            content.body = "This is the notification you asked for."
            content.sound = .default
            let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 3, repeats: false)
            do {
                try await center.add(UNNotificationRequest(identifier: UUID().uuidString, content: content, trigger: trigger))
                c.status = "pass"
                return "On its way"
            } catch {
                c.status = "fail"
                c.reason = error.localizedDescription
                return error.localizedDescription
            }
        })
        await c.page.untilClosed()
    }

    static func face(_ c: Ctx) async throws {
        c.note("LAContext")
        c.show(OneButton(title: "Ask for Face ID", hint: "") {
            let context = LAContext()
            var trouble: NSError?
            guard context.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &trouble) else {
                c.status = "skip"
                c.reason = trouble?.localizedDescription ?? "not set up on this device"
                return c.reason
            }
            do {
                let ok = try await context.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "To test it")
                c.status = ok ? "pass" : "fail"
                return ok ? "It is you" : "Not recognized"
            } catch {
                c.status = "pass"
                c.note("answered with: \(error.localizedDescription)")
                return error.localizedDescription
            }
        })
        await c.page.untilClosed()
    }

    static func place(_ c: Ctx) async throws {
        c.note("CLLocationManager")
        let finder = PlaceFinder()
        c.show(OneButton(title: "Where am I?", hint: "") {
            let answer = await finder.find()
            switch answer {
            case .success(let place):
                c.status = "pass"
                return String(format: "%.4f, %.4f, within %.0f m", place.coordinate.latitude, place.coordinate.longitude, place.horizontalAccuracy)
            case .failure(let error):
                c.status = "fail"
                c.reason = error.localizedDescription
                return error.localizedDescription
            }
        })
        await c.page.untilClosed()
    }

    static func away(_ c: Ctx) async throws {
        c.note("UIApplication notifications")
        let counter = AwayCounter()
        c.show(AwayView(counter: counter))
        await c.page.untilClosed()
        if counter.left > 0 {
            c.status = counter.back > 0 ? "pass" : "fail"
            c.note("left \(counter.left), came back \(counter.back), memory warnings \(counter.warnings)")
        }
    }

    static func sensor(_ c: Ctx) async throws {
        c.note("CMMotionManager device motion")
        let manager = CMMotionManager()
        guard manager.isDeviceMotionAvailable else { throw Stop.skip("no motion sensor on this device") }
        manager.deviceMotionUpdateInterval = 1.0 / 100
        manager.startDeviceMotionUpdates()
        defer { manager.stopDeviceMotionUpdates() }
        let ball = UIView(frame: CGRect(x: 0, y: 0, width: 56, height: 56))
        ball.backgroundColor = Look.accent
        ball.layer.cornerRadius = 28
        c.stage.addSubview(ball)
        let bounds = c.stage.bounds.insetBy(dx: 28, dy: 28)
        var place = CGPoint(x: bounds.midX, y: bounds.midY)
        var speed = CGPoint.zero
        await c.motion(3600, stop: { c.dead }) { _, dt in
            guard let gravity = manager.deviceMotion?.gravity else { return }
            let step = CGFloat(min(dt, 0.05))
            speed.x = (speed.x + CGFloat(gravity.x) * 2400 * step) * 0.995
            speed.y = (speed.y - CGFloat(gravity.y) * 2400 * step) * 0.995
            place.x += speed.x * step
            place.y += speed.y * step
            if place.x < bounds.minX || place.x > bounds.maxX { speed.x *= -0.5 }
            if place.y < bounds.minY || place.y > bounds.maxY { speed.y *= -0.5 }
            place.x = min(max(place.x, bounds.minX), bounds.maxX)
            place.y = min(max(place.y, bounds.minY), bounds.maxY)
            ball.center = place
        }
        if let all = c.frames["all"] { c.frames["all"] = Array(all.suffix(20_000)) }
        c.status = manager.deviceMotion == nil ? "fail" : "pass"
    }

    static func voice(_ c: Ctx) async throws {
        c.note("SwiftUI accessibility modifiers")
        c.show(VoiceView { c.status = "look" })
        await c.page.untilClosed()
    }
}

private struct FactsView: View {
    struct Fact: Identifiable {
        let id: String
        let value: String
    }

    let facts: [Fact]

    var body: some View {
        List(facts) { fact in LabeledContent(fact.id, value: fact.value) }
    }
}

private struct OneButton: View {
    let title: String
    let hint: String
    let action: @MainActor () async -> String
    @State private var answer = ""

    var body: some View {
        VStack(spacing: 24) {
            Button(title) { Task { @MainActor in answer = await action() } }
                .buttonStyle(.borderedProminent)
            Text(answer.isEmpty ? hint : answer).multilineTextAlignment(.center)
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}

@MainActor
private final class PlaceFinder: NSObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var gate = Gate<Result<CLLocation, Error>>()

    override init() {
        super.init()
        manager.delegate = self
    }

    func find() async -> Result<CLLocation, Error> {
        gate = Gate<Result<CLLocation, Error>>()
        if manager.authorizationStatus == .notDetermined { manager.requestWhenInUseAuthorization() } else { ask() }
        return await gate.wait(seconds: 60, otherwise: .failure(Stop.fail("no answer within 60 s")))
    }

    private func ask() {
        switch manager.authorizationStatus {
        case .authorizedWhenInUse, .authorizedAlways: manager.requestLocation()
        case .notDetermined: break
        default: gate.open(.failure(Stop.skip("the location was not allowed")))
        }
    }

    nonisolated func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        Task { @MainActor in self.ask() }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let place = locations.last else { return }
        Task { @MainActor in self.gate.open(.success(place)) }
    }

    nonisolated func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        Task { @MainActor in self.gate.open(.failure(error)) }
    }
}

@MainActor
private final class AwayCounter: ObservableObject {
    @Published var left = 0
    @Published var back = 0
    @Published var warnings = 0
}

private struct AwayView: View {
    @ObservedObject var counter: AwayCounter

    var body: some View {
        List {
            LabeledContent("Left", value: "\(counter.left)")
            LabeledContent("Came back", value: "\(counter.back)")
            LabeledContent("Memory warnings", value: "\(counter.warnings)")
            Text("Go to the Home Screen and come back.").foregroundStyle(.secondary)
        }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didEnterBackgroundNotification)) { _ in counter.left += 1 }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willEnterForegroundNotification)) { _ in counter.back += 1 }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didReceiveMemoryWarningNotification)) { _ in counter.warnings += 1 }
    }
}

private struct VoiceView: View {
    let used: () -> Void
    @State private var level = 40.0

    var body: some View {
        VStack(spacing: 32) {
            Text("Volume").font(.title.bold()).accessibilityAddTraits(.isHeader)
            Button {
                used()
                UIAccessibility.post(notification: .announcement, argument: "Saved. This is a live message.")
            } label: { Image(systemName: "square.and.arrow.down").font(.title) }
                .buttonStyle(.borderedProminent)
                .accessibilityLabel("Save the volume")
            Slider(value: $level, in: 0...100, step: 5)
                .accessibilityLabel("Volume")
                .accessibilityValue("\(Int(level)) percent")
        }
        .padding(32)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }
}
