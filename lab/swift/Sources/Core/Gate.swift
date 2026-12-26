import Foundation
import QuartzCore
import UIKit

/// A value that arrives once, from a delegate or a callback, and that somebody waits for.
@MainActor
final class Gate<T> {
    private var value: T?
    private var waiting: CheckedContinuation<T, Never>?
    var isOpen: Bool { value != nil }

    func open(_ new: T) {
        guard value == nil else { return }
        value = new
        waiting?.resume(returning: new)
        waiting = nil
    }

    func wait() async -> T {
        if let value { return value }
        return await withCheckedContinuation { (c: CheckedContinuation<T, Never>) in waiting = c }
    }

    /// Opens with `fallback` when nothing came in time.
    func wait(seconds: Double, otherwise fallback: T) async -> T {
        let timer = Task { @MainActor in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            if !Task.isCancelled { self.open(fallback) }
        }
        let result = await wait()
        timer.cancel()
        return result
    }
}

/// Calls back at the next screen refresh, after what was changed before has been committed.
@MainActor
private final class OneFrame: NSObject {
    private var done: (() -> Void)?

    init(_ done: @escaping () -> Void) {
        self.done = done
        super.init()
        let link = CADisplayLink(target: self, selector: #selector(tick(_:)))
        link.add(to: .main, forMode: .common)
    }

    @objc private func tick(_ link: CADisplayLink) {
        link.invalidate()
        done?()
        done = nil
    }
}

@MainActor
func nextFrame() async {
    await withCheckedContinuation { (c: CheckedContinuation<Void, Never>) in
        _ = OneFrame { c.resume() } // the display link keeps it alive
    }
}

/// Holds and releases everything Core Animation runs below a layer.
@MainActor
enum LayerHold {
    static func freeze(_ layer: CALayer) {
        let time = layer.convertTime(CACurrentMediaTime(), from: nil)
        layer.speed = 0
        layer.timeOffset = time
    }

    static func thaw(_ layer: CALayer) {
        let paused = layer.timeOffset
        layer.speed = 1
        layer.timeOffset = 0
        layer.beginTime = 0
        layer.beginTime = layer.convertTime(CACurrentMediaTime(), from: nil) - paused
    }
}
