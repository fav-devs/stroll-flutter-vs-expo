import ExpoModulesCore
import UIKit

/// What is really on the screen. Blood goes on while the main thread stands still, so the lab
/// has to ask here before it takes a picture.
final class Stage: NSObject {
  static let shared = Stage()

  /// The newest drawing that is mounted.
  var page: Double = 0
  private var keyboard: CGRect?
  private var keyboardsAsked = 0
  private var waits: [Wait] = []
  private var link: CADisplayLink?
  private var last: CFTimeInterval = 0

  private final class Wait {
    var ends: CFTimeInterval
    let latest: CFTimeInterval
    let look: (_ now: CFTimeInterval, _ gap: CFTimeInterval) -> String?
    let late: () -> String
    let promise: Promise

    init(ends: CFTimeInterval, look: @escaping (CFTimeInterval, CFTimeInterval) -> String?, late: @escaping () -> String, promise: Promise) {
      self.ends = ends
      latest = ends + 12
      self.look = look
      self.late = late
      self.promise = promise
    }
  }

  override private init() {
    super.init()
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(keyboardAsked), name: UIResponder.keyboardWillShowNotification, object: nil)
    center.addObserver(self, selector: #selector(keyboardCame(_:)), name: UIResponder.keyboardDidShowNotification, object: nil)
    center.addObserver(self, selector: #selector(keyboardLeft), name: UIResponder.keyboardDidHideNotification, object: nil)
  }

  @objc private func keyboardAsked() { keyboardsAsked += 1 }

  @objc private func keyboardCame(_ note: Notification) {
    keyboard = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue
  }

  @objc private func keyboardLeft() { keyboard = nil }

  /// Answers when drawing `page` is mounted and the main thread has then run for `ms` without a stop:
  /// "1 <longest stop in ms>", or "0 ..." if that did not happen within 8 s more, not counting up to 12 s of stops.
  func settled(_ page: Double, _ ms: Double, _ promise: Promise) {
    var since: CFTimeInterval?
    var longest: CFTimeInterval = 0
    add(within: ms / 1000 + 8, promise, late: { "\(self.page >= page ? 1 : 0) \(Int(longest * 1000))" }) { now, gap in
      longest = max(longest, gap)
      if self.page < page { return nil }
      guard let start = since, gap < 0.25 else {
        since = now
        return nil
      }
      return now - start >= ms / 1000 ? "1 \(Int(longest * 1000))" : nil
    }
  }

  /// Answers "yes ..." when it can be seen, or "no ..." when it could not within `ms`.
  func seen(_ what: String, _ ms: Double, _ promise: Promise) {
    add(within: ms / 1000, promise, late: { "no \(self.missing(what))" }) { _, _ in
      switch what {
      case "keyboard":
        guard let top = self.keyboardTop(), let field = self.focused() else { return nil }
        return field.maxY <= top + 1 && field.minY >= 0 ? "yes \(Int(top - field.maxY)) points above the keyboard" : nil
      case "gone":
        return self.presented() == nil ? "yes" : nil
      default:
        guard let shown = self.presented(), !shown.isBeingPresented, !shown.isBeingDismissed else { return nil }
        return "yes \(type(of: shown))"
      }
    }
  }

  /// With a hardware keyboard UIKit reports one too, but outside the screen or as a thin bar.
  private func keyboardTop() -> CGFloat? {
    guard let keyboard, UIScreen.main.bounds.intersection(keyboard).height > 120 else { return nil }
    return keyboard.minY
  }

  private func missing(_ what: String) -> String {
    switch what {
    case "keyboard":
      guard keyboard != nil else {
        return keyboardsAsked == 0
          ? "the keyboard did not come up: no field took the focus"
          : "the keyboard was on its way \(keyboardsAsked) times and went again, and \(focused() == nil ? "no field has" : "a field still has") the focus"
      }
      guard let top = keyboardTop() else { return "UIKit reports a keyboard, but it is not on the screen (is a hardware keyboard connected?)" }
      guard let field = focused() else { return "the keyboard is up, but no field has the focus" }
      return "the keyboard starts at \(Int(top)) and the field ends at \(Int(field.maxY)): it is covered"
    case "gone":
      return "it did not close"
    default:
      return presented() == nil ? "UIKit presented nothing" : "it was still on its way in or out"
    }
  }

  private func add(within seconds: Double, _ promise: Promise, late: @escaping () -> String, look: @escaping (CFTimeInterval, CFTimeInterval) -> String?) {
    waits.append(Wait(ends: CACurrentMediaTime() + seconds, look: look, late: late, promise: promise))
    if link != nil { return }
    last = CACurrentMediaTime()
    let next = CADisplayLink(target: self, selector: #selector(tick))
    next.add(to: .main, forMode: .common)
    link = next
  }

  @objc private func tick() {
    let now = CACurrentMediaTime()
    let gap = now - last
    last = now
    waits = waits.filter { wait in
      if gap > 0.25 { wait.ends = min(wait.ends + gap, wait.latest) }
      guard let answer = wait.look(now, gap) ?? (now > wait.ends ? wait.late() : nil) else { return true }
      wait.promise.resolve(answer)
      return false
    }
    if waits.isEmpty {
      link?.invalidate()
      link = nil
    }
  }

  private var windows: [UIWindow] {
    UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap { $0.windows }.filter { !$0.isHidden }
  }

  private func presented() -> UIViewController? {
    func top(_ controller: UIViewController) -> UIViewController? {
      if let next = controller.presentedViewController { return top(next) ?? next }
      for child in controller.children {
        if let found = top(child) { return found }
      }
      return nil
    }
    for window in windows {
      if let root = window.rootViewController, let found = top(root) { return found }
    }
    return nil
  }

  /// Where the view with the focus is on the screen.
  private func focused() -> CGRect? {
    func find(_ view: UIView) -> UIView? {
      if view.isFirstResponder { return view }
      for child in view.subviews {
        if let found = find(child) { return found }
      }
      return nil
    }
    for window in windows {
      if let view = find(window) { return view.convert(view.bounds, to: nil) }
    }
    return nil
  }
}
