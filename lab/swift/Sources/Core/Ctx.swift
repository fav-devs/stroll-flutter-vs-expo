import SwiftUI
import UIKit

typealias TestBody = @MainActor (Ctx) async throws -> Void

/// What a test gets: a place to draw, a clock, and somewhere to put its numbers.
@MainActor
final class Ctx {
    let info: TestInfo
    let page: TestPage
    let run: String
    let byHand: Bool
    /// "", or "@swiftui" and "@coreanimation" for the extra entries.
    let suffix: String

    var how = "system"
    var notes: [String] = []
    var metrics: [String: Double] = [:]
    var samples: [String: [Double]] = [:]
    var frames: [String: [Double]] = [:]
    var status: String?
    var reason = ""
    private(set) var extras: [Ctx] = []
    private let began = clockNow()
    private var ended: Double?
    private var elsewhere: Double = 0

    init(info: TestInfo, page: TestPage, run: String, byHand: Bool, suffix: String = "") {
        self.info = info
        self.page = page
        self.run = run
        self.byHand = byHand
        self.suffix = suffix
    }

    var stage: UIView { page.stage }
    var size: CGSize { page.stage.bounds.size }
    /// The page was closed or ran out of time.
    var dead: Bool { page.closed }
    var collector: Collector { Collector.shared }

    func note(_ text: String) { if !notes.contains(text) { notes.append(text) } }
    func sample(_ name: String, _ value: Double) { samples[name, default: []].append(clean(value)) }
    func metric(_ name: String, _ value: Double) { metrics[name] = clean(value) }

    func needCollector() throws {
        if !Collector.shared.alive { throw Stop.noCollector }
    }

    /// Runs the same test another way and saves it as its own entry, `<id>@<name>`.
    func variant(_ name: String, _ body: TestBody) async {
        if dead { return }
        let extra = Ctx(info: info, page: page, run: run, byHand: byHand, suffix: "@" + name)
        await extra.perform(body)
        elsewhere += extra.ended ?? 0
        if !dead { extras.append(extra) }
    }

    func perform(_ body: TestBody) async {
        do {
            try await body(self)
        } catch let stop as Stop {
            status = stop.status
            reason = stop.reason
        } catch {
            status = "fail"
            reason = error.localizedDescription
        }
        ended = milliseconds(since: began) - elsewhere
    }

    var result: TestResult {
        let usual = info.kind == "look" ? "look" : "pass"
        var state = status ?? usual
        var why = reason
        let measured = frames.filter { !$0.value.isEmpty }
        if state == "pass", !frames.isEmpty, measured.isEmpty {
            state = "fail"
            why = "no frames were measured"
        }
        return TestResult(id: info.id + suffix, status: state, how: how, ms: clean(ended ?? milliseconds(since: began)),
                          reason: why, notes: notes.joined(separator: ". "), metrics: metrics, samples: samples,
                          frames: measured, frame_source: measured.isEmpty ? nil : "ui")
    }

    // MARK: Time

    /// Time for the screen to come to rest.
    func settle(_ seconds: Double = 0.35) async {
        CATransaction.flush()
        await pause(seconds)
    }

    /// Lets a person see something that an automatic run shows only for its picture.
    func linger(_ seconds: Double = 2) async {
        if byHand, !dead { await pause(seconds) }
    }

    /// Checks every 2 ms. False when the time ran out.
    func until(_ seconds: Double, _ check: () -> Bool) async -> Bool {
        let start = clockNow()
        while !check() {
            if dead || Task.isCancelled || milliseconds(since: start) > seconds * 1000 { return false }
            await pause(0.002)
        }
        return true
    }

    // MARK: Pictures

    func rect(of view: UIView) -> CGRect { view.convert(view.bounds, to: nil) }

    /// Asks for a picture and waits for it. Without a rect, of the stage; `whole` is the whole screen.
    func shot(_ phase: String, rect: CGRect? = nil, whole: Bool = false) async {
        if dead { return }
        CATransaction.flush()
        await nextFrame()
        await nextFrame()
        let everything: CGRect = page.view.window?.bounds ?? page.view.bounds
        let area = whole ? everything : (rect ?? self.rect(of: stage))
        if Collector.shared.alive {
            await Collector.shared.shot(run: run, test: info.id, phase: phase + suffix, rect: area, dpr: Double(UIScreen.main.scale))
        } else if byHand {
            await pause(0.4)
        }
    }

    /// A moment of a motion at which the clock holds still for a picture.
    func hold(_ at: Double, _ phase: String, rect: CGRect? = nil, whole: Bool = false) -> FrameClock.Halt {
        FrameClock.Halt(at: at) { await self.shot(phase, rect: rect, whole: whole) }
    }

    // MARK: Motion

    /// Runs `step` on every refresh and keeps the frame times under `key`.
    func motion(_ seconds: Double, key: String? = "all", halts: [FrameClock.Halt] = [], stop: (() -> Bool)? = nil,
                _ step: @escaping (Double, Double) -> Void) async {
        if dead { return }
        let clock = FrameClock()
        let times = await clock.run(seconds: seconds, halts: halts, stop: { [weak page] in
            (page?.closed ?? true) || (stop?() ?? false)
        }, step: step)
        if let key { frames[key, default: []] += times }
    }

    /// Only watches the frames of animations that run by themselves.
    func watch(_ seconds: Double, key: String? = "all") async {
        await motion(seconds, key: key) { _, _ in }
    }

    // MARK: Stage

    @discardableResult
    func show<V: View>(_ view: V, frame: CGRect? = nil) -> UIHostingController<V> {
        let host = UIHostingController(rootView: view)
        page.embed(host, frame: frame)
        return host
    }

    func clear() { page.clear() }
}
