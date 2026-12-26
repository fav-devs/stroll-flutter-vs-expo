import QuartzCore
import UIKit

/// Runs a step on every screen refresh of the main thread and keeps the time between refreshes.
@MainActor
final class FrameClock: NSObject {
    struct Halt {
        let at: Double
        let action: () async -> Void
    }

    private var link: CADisplayLink?
    private var last: CFTimeInterval = 0
    private var elapsed: Double = 0
    private var length: Double = 0
    private var held = false
    private var halts: [Halt] = []
    private var step: ((Double, Double) -> Void)?
    private var stop: (() -> Bool)?
    private var done: CheckedContinuation<[Double], Never>?
    private var frames: [Double] = []
    var onLink: ((CADisplayLink) -> Void)?

    /// `step` gets the time so far and the time since the last frame, in seconds. Halts hold the clock while they run.
    func run(seconds: Double, halts: [Halt] = [], stop: (() -> Bool)? = nil,
             step: @escaping (Double, Double) -> Void) async -> [Double] {
        self.halts = halts.sorted { $0.at < $1.at }
        self.length = seconds
        self.step = step
        self.stop = stop
        last = 0
        elapsed = 0
        frames = []
        frames.reserveCapacity(Int(seconds * 130) + 16)
        return await withCheckedContinuation { (c: CheckedContinuation<[Double], Never>) in
            done = c
            let link = CADisplayLink(target: self, selector: #selector(tick(_:)))
            let top = Float(UIScreen.main.maximumFramesPerSecond)
            link.preferredFrameRateRange = CAFrameRateRange(minimum: min(80, top), maximum: top, preferred: top)
            link.add(to: .main, forMode: .common)
            self.link = link
        }
    }

    @objc private func tick(_ link: CADisplayLink) {
        if held { return }
        let now = link.timestamp
        var delta: Double = 0
        if last > 0 {
            delta = now - last
            elapsed += delta
            if elapsed > 0.3 { frames.append(clean(delta * 1000)) }
        }
        last = now
        onLink?(link)
        step?(min(elapsed, length), delta)
        if elapsed >= length || (stop?() ?? false) {
            finish()
            return
        }
        if let halt = halts.first, elapsed >= halt.at {
            halts.removeFirst()
            held = true
            Task { @MainActor in
                await halt.action()
                self.last = 0 // the time held does not count
                self.held = false
            }
        }
    }

    private func finish() {
        link?.invalidate()
        link = nil
        step = nil
        stop = nil
        halts = []
        let c = done
        done = nil
        c?.resume(returning: frames)
    }
}
