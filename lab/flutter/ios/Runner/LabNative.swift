import Flutter
import UIKit

/// The lab's own native code: real liquid glass with the switches the tests need
/// (effect on and off, several shapes in one glass container), an empty call for
/// work.bridge, facts about the phone, and a way to close a system dialog by code.
enum LabNative {
  static func register(with registrar: FlutterPluginRegistrar) {
    registrar.register(LabGlassFactory(messenger: registrar.messenger()), withId: "lab/glass")
    let channel = FlutterMethodChannel(name: "lab/native", binaryMessenger: registrar.messenger())
    channel.setMethodCallHandler { call, result in
      switch call.method {
      case "ping":
        result(nil)
      case "facts":
        result(facts())
      case "dismiss":
        dismiss { result(nil) }
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  private static var scenes: [UIWindowScene] {
    UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
  }

  private static func facts() -> [String: Any] {
    [
      "hz": scenes.first?.screen.maximumFramesPerSecond ?? 0,
      "lowPower": ProcessInfo.processInfo.isLowPowerModeEnabled,
      "reduceMotion": UIAccessibility.isReduceMotionEnabled,
      "reduceTransparency": UIAccessibility.isReduceTransparencyEnabled,
    ]
  }

  private static func dismiss(_ done: @escaping () -> Void) {
    let presenter = scenes.flatMap { $0.windows }
      .compactMap { $0.rootViewController }
      .first { $0.presentedViewController != nil }
    guard let presenter = presenter else { return done() }
    presenter.dismiss(animated: true, completion: done)
  }
}

final class LabGlassFactory: NSObject, FlutterPlatformViewFactory {
  private let messenger: FlutterBinaryMessenger

  init(messenger: FlutterBinaryMessenger) {
    self.messenger = messenger
    super.init()
  }

  func createArgsCodec() -> FlutterMessageCodec & NSObjectProtocol {
    FlutterStandardMessageCodec.sharedInstance()
  }

  func create(
    withFrame frame: CGRect, viewIdentifier viewId: Int64, arguments args: Any?
  ) -> FlutterPlatformView {
    if #available(iOS 26.0, *) {
      return LabGlassView(
        frame: frame, id: viewId, args: args as? [String: Any] ?? [:], messenger: messenger)
    }
    return LabNoGlass(frame: frame)
  }
}

/// Before iOS 26 there is no glass. The Dart side reports that and never shows this.
final class LabNoGlass: NSObject, FlutterPlatformView {
  private let empty: UIView

  init(frame: CGRect) {
    empty = UIView(frame: frame)
    super.init()
  }

  func view() -> UIView { empty }
}

/// One `UIVisualEffectView` with a `UIGlassEffect` that fills the platform view or, when
/// `shapes` is given, one per shape inside a `UIGlassContainerEffect`, so they can merge.
@available(iOS 26.0, *)
final class LabGlassView: NSObject, FlutterPlatformView {
  private let root: UIView
  private let holder: UIView
  private var panes: [UIVisualEffectView] = []
  private let content = UIStackView()
  private let channel: FlutterMethodChannel
  private let clear: Bool
  private let interactive: Bool
  private let tint: UIColor?
  private let radius: CGFloat
  private var shapes: [[Double]]

  init(frame: CGRect, id: Int64, args: [String: Any], messenger: FlutterBinaryMessenger) {
    let base = UIView(frame: frame)
    let given = args["shapes"] as? [[Double]] ?? []
    root = base
    shapes = given
    channel = FlutterMethodChannel(name: "lab/glass/\(id)", binaryMessenger: messenger)
    clear = args["clear"] as? Bool ?? false
    interactive = args["interactive"] as? Bool ?? false
    tint = (args["tint"] as? NSNumber).map { LabGlassView.color($0.int64Value) }
    radius = CGFloat((args["radius"] as? NSNumber)?.doubleValue ?? 0)

    if given.isEmpty {
      holder = base
    } else {
      let effect = UIGlassContainerEffect()
      effect.spacing = CGFloat((args["spacing"] as? NSNumber)?.doubleValue ?? 0)
      let container = UIVisualEffectView(effect: effect)
      container.frame = base.bounds
      container.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      base.addSubview(container)
      holder = container.contentView
    }
    super.init()

    root.backgroundColor = .clear
    if let dark = args["dark"] as? Bool {
      root.overrideUserInterfaceStyle = dark ? .dark : .light
    }
    for _ in 0..<max(given.count, 1) {
      let pane = UIVisualEffectView(effect: glass())
      holder.addSubview(pane)
      panes.append(pane)
    }
    addContent(label: args["label"] as? String, symbols: args["symbols"] as? [String] ?? [])
    if given.isEmpty {
      panes[0].frame = root.bounds
      panes[0].autoresizingMask = [.flexibleWidth, .flexibleHeight]
      panes[0].cornerConfiguration = .corners(radius: .fixed(radius))
    } else {
      place()
    }

    channel.setMethodCallHandler { [weak self] call, result in
      guard let self = self else { return result(nil) }
      switch call.method {
      case "effect":
        let args = call.arguments as? [String: Any] ?? [:]
        let on = args["on"] as? Bool ?? true
        let seconds = (args["seconds"] as? NSNumber)?.doubleValue ?? 0
        UIView.animate(withDuration: seconds) {
          self.panes.forEach { $0.effect = on ? self.glass() : nil }
        }
        result(nil)
      case "shapes":
        if let next = call.arguments as? [[Double]], next.count == self.panes.count {
          self.shapes = next
          self.place()
        }
        result(nil)
      default:
        result(FlutterMethodNotImplemented)
      }
    }
  }

  func view() -> UIView { root }

  private func glass() -> UIGlassEffect {
    let effect = UIGlassEffect(style: clear ? .clear : .regular)
    effect.tintColor = tint
    effect.isInteractive = interactive
    return effect
  }

  /// Each shape is x, y, width, height, corner radius and how visible its content is.
  private func place() {
    for (pane, s) in zip(panes, shapes) where s.count >= 5 {
      pane.frame = CGRect(x: s[0], y: s[1], width: s[2], height: s[3])
      pane.cornerConfiguration = .corners(radius: .fixed(CGFloat(s[4])))
    }
    if let first = shapes.first, first.count >= 6 {
      content.alpha = CGFloat(first[5])
    }
  }

  private func addContent(label text: String?, symbols: [String]) {
    guard text != nil || !symbols.isEmpty else { return }
    content.distribution = .fillEqually
    content.alignment = .center
    if let text = text {
      let label = UILabel()
      label.text = text
      label.font = .systemFont(ofSize: 22, weight: .semibold)
      label.textColor = .label
      label.textAlignment = .center
      content.addArrangedSubview(label)
    }
    for name in symbols {
      let image = UIImageView(image: UIImage(systemName: name))
      image.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 22, weight: .medium)
      image.tintColor = .label
      image.contentMode = .center
      content.addArrangedSubview(image)
    }
    let host = panes[0].contentView
    content.frame = host.bounds
    content.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    host.addSubview(content)
  }

  private static func color(_ argb: Int64) -> UIColor {
    UIColor(
      red: CGFloat((argb >> 16) & 0xFF) / 255, green: CGFloat((argb >> 8) & 0xFF) / 255,
      blue: CGFloat(argb & 0xFF) / 255, alpha: CGFloat((argb >> 24) & 0xFF) / 255)
  }
}
