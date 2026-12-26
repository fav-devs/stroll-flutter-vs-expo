import ExpoModulesCore
import UIKit

/// The lab's stopwatch. Blood draws on the code thread, so only the main thread knows
/// when a drawing was really shown.
public final class LabFramesModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LabFrames")

    AsyncFunction("start") { FrameLog.shared.start() }.runOnQueue(.main)

    AsyncFunction("stop") { () -> [String: Any] in FrameLog.shared.stop() }.runOnQueue(.main)

    AsyncFunction("settled") { (page: Double, ms: Double, promise: Promise) in Stage.shared.settled(page, ms, promise) }.runOnQueue(.main)

    AsyncFunction("seen") { (what: String, ms: Double, promise: Promise) in Stage.shared.seen(what, ms, promise) }.runOnQueue(.main)

    AsyncFunction("facts") { () -> [String: Any] in
      _ = Stage.shared
      return [
        "model": ProcessInfo.processInfo.environment["SIMULATOR_MODEL_IDENTIFIER"] ?? "",
        "hz": UIScreen.main.maximumFramesPerSecond,
        "low_power": ProcessInfo.processInfo.isLowPowerModeEnabled,
      ]
    }.runOnQueue(.main)

    Function("ping") { () -> Int in 1 }

    View(BeatView.self) {
      Prop("turn") { (_: BeatView, _: Double) in FrameLog.shared.drawn = true }
      Prop("page") { (_: BeatView, page: Double) in Stage.shared.page = max(Stage.shared.page, page) }
      Prop("blank") { (_: BeatView, blank: Bool) in FrameLog.shared.blank = blank }
    }
  }
}

/// Put in a drawing with a prop that changes every time: when the prop arrives, that drawing is mounted.
final class BeatView: ExpoView {}

final class FrameLog: NSObject {
  static let shared = FrameLog()
  var drawn = false
  var blank = false
  private var link: CADisplayLink?
  private var from: CFTimeInterval = 0
  private var ticks: [Double] = []
  private var fresh: [Double] = []
  private var blanks = 0

  func start() {
    link?.invalidate()
    ticks.removeAll()
    fresh.removeAll()
    blanks = 0
    drawn = false
    blank = false
    from = CACurrentMediaTime()
    let next = CADisplayLink(target: self, selector: #selector(tick(_:)))
    next.add(to: .main, forMode: .common)
    link = next
  }

  @objc private func tick(_ link: CADisplayLink) {
    let now = (link.timestamp - from) * 1000
    ticks.append(now)
    if !drawn { return }
    drawn = false
    fresh.append(now)
    if blank { blanks += 1 }
  }

  func stop() -> [String: Any] {
    link?.invalidate()
    link = nil
    return ["ticks": ticks, "fresh": fresh, "blanks": blanks]
  }
}
