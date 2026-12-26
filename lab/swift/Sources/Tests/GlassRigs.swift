import SwiftUI
import UIKit

/// The handles a glass test needs, over UIKit and over SwiftUI, so that each test is written once.
@MainActor
protocol GlassRig: AnyObject {
    var name: String { get }
    func install(_ c: Ctx)
    var kind: GlassKind { get set }
    var parentAlpha: CGFloat { get set }
    /// Moves the parent of the glass, not the backdrop.
    var parentOffset: CGPoint { get set }
    /// Moves everything, backdrop included, like a screen that leaves.
    var wholeOffset: CGFloat { get set }
    var glassOffset: CGFloat { get set }
    var glassScale: CGFloat { get set }
    var glassMounted: Bool { get set }
    var parentMounted: Bool { get set }
    var neighbour: Bool { get set }
    var backdropShift: CGFloat { get set }
    /// Animates the effect itself off and on. The parent's opacity stays 1.
    func setEffect(_ on: Bool, seconds: Double)
}

@available(iOS 26, *)
@MainActor
enum Glass26 {
    static func effect(_ kind: GlassKind, interactive: Bool = false) -> UIVisualEffect? {
        let effect: UIGlassEffect
        switch kind {
        case .none:
            return nil
        case .regular:
            effect = UIGlassEffect(style: .regular)
        case .clear:
            effect = UIGlassEffect(style: .clear)
        case .tinted:
            effect = UIGlassEffect(style: .regular)
            effect.tintColor = Look.accent.withAlphaComponent(0.6)
        }
        effect.isInteractive = interactive
        return effect
    }

    static func view(_ kind: GlassKind, frame: CGRect, radius: CGFloat, interactive: Bool = false) -> UIVisualEffectView {
        let view = UIVisualEffectView(effect: effect(kind, interactive: interactive))
        view.frame = frame
        view.cornerConfiguration = .corners(radius: .fixed(Double(radius)))
        return view
    }

    static func swiftUI(_ kind: GlassKind) -> Glass {
        switch kind {
        case .none: return .identity
        case .regular: return .regular
        case .clear: return .clear
        case .tinted: return .regular.tint(Color(uiColor: Look.accent).opacity(0.6))
        }
    }
}

// MARK: - UIKit

@available(iOS 26, *)
@MainActor
final class UIKitGlass: GlassRig {
    let name = "UIVisualEffectView with UIGlassEffect"
    private let whole = UIView()
    private let backdrop = StripesView(frame: CGRect(origin: .zero, size: GlassStage.size))
    private(set) var parent = UIView()
    private var glass: UIVisualEffectView?
    private var beside: UIView?

    func install(_ c: Ctx) {
        whole.frame = GlassStage.frame(in: c)
        whole.addSubview(backdrop)
        c.stage.addSubview(whole)
        GlassStage.caption(c, "UIKit, UIGlassEffect")
        parentMounted = true
        glassMounted = true
    }

    var kind: GlassKind = .regular { didSet { glass?.effect = Glass26.effect(kind) } }
    var parentAlpha: CGFloat = 1 { didSet { parent.alpha = parentAlpha } }
    var parentOffset: CGPoint = .zero {
        didSet { parent.transform = CGAffineTransform(translationX: parentOffset.x, y: parentOffset.y) }
    }
    var wholeOffset: CGFloat = 0 { didSet { whole.transform = CGAffineTransform(translationX: wholeOffset, y: 0) } }
    var glassOffset: CGFloat = 0 { didSet { place() } }
    var glassScale: CGFloat = 1 { didSet { place() } }
    var backdropShift: CGFloat = 0 { didSet { backdrop.shift = backdropShift } }

    private func place() {
        glass?.transform = CGAffineTransform(translationX: glassOffset, y: 0).scaledBy(x: glassScale, y: glassScale)
    }

    var glassMounted = false {
        didSet {
            guard glassMounted != oldValue else { return }
            if glassMounted {
                let new = Glass26.view(kind, frame: GlassStage.glass, radius: GlassStage.radius)
                parent.addSubview(new)
                glass = new
                place()
            } else {
                glass?.removeFromSuperview()
                glass = nil
            }
        }
    }

    var parentMounted = false {
        didSet {
            guard parentMounted != oldValue else { return }
            if parentMounted {
                let new = UIView(frame: CGRect(origin: .zero, size: GlassStage.size))
                new.alpha = parentAlpha
                parent = new
                if glassMounted { // a new parent is born with its glass inside
                    let inside = Glass26.view(kind, frame: GlassStage.glass, radius: GlassStage.radius)
                    new.addSubview(inside)
                    glass = inside
                }
                whole.addSubview(new)
            } else {
                parent.removeFromSuperview()
                glass = nil
            }
        }
    }

    var neighbour = false {
        didSet {
            guard neighbour != oldValue else { return }
            if neighbour {
                let new = UIView(frame: CGRect(x: 60, y: 60, width: 60, height: 60))
                new.backgroundColor = Look.accent
                new.layer.cornerRadius = 16
                parent.addSubview(new)
                beside = new
            } else {
                beside?.removeFromSuperview()
                beside = nil
            }
        }
    }

    func setEffect(_ on: Bool, seconds: Double) {
        UIView.animate(withDuration: seconds) {
            self.glass?.effect = on ? Glass26.effect(self.kind) : nil
        }
    }

    /// The other way to fade: one call, and the render server does the rest.
    func fadeParent(to alpha: CGFloat, seconds: Double) {
        UIView.animate(withDuration: seconds, delay: 0, options: [.curveEaseInOut]) {
            self.parent.alpha = alpha
        }
    }
}

// MARK: - SwiftUI

@MainActor
final class GlassModel: ObservableObject {
    @Published var kind: GlassKind = .regular
    @Published var parentAlpha: CGFloat = 1
    @Published var parentOffset: CGPoint = .zero
    @Published var wholeOffset: CGFloat = 0
    @Published var glassOffset: CGFloat = 0
    @Published var glassScale: CGFloat = 1
    @Published var glassMounted = true
    @Published var parentMounted = true
    @Published var neighbour = false
    @Published var backdropShift: CGFloat = 0
    @Published var effectOn = true
}

@available(iOS 26, *)
struct GlassStageView: View {
    @ObservedObject var model: GlassModel

    var body: some View {
        ZStack {
            StripesPicture(shift: model.backdropShift)
            if model.parentMounted { parent }
        }
        .frame(width: GlassStage.size.width, height: GlassStage.size.height)
        .offset(x: model.wholeOffset)
    }

    private var parent: some View {
        ZStack {
            Color.clear
            if model.neighbour {
                RoundedRectangle(cornerRadius: 16)
                    .fill(Color(uiColor: Look.accent))
                    .frame(width: 60, height: 60)
                    .position(x: 90, y: 90)
            }
            if model.glassMounted { glass }
        }
        .frame(width: GlassStage.size.width, height: GlassStage.size.height)
        .opacity(Double(model.parentAlpha))
        .offset(x: model.parentOffset.x, y: model.parentOffset.y)
    }

    private var glass: some View {
        Color.clear
            .frame(width: GlassStage.glass.width, height: GlassStage.glass.height)
            .glassEffect(model.effectOn ? Glass26.swiftUI(model.kind) : .identity,
                         in: RoundedRectangle(cornerRadius: GlassStage.radius))
            .scaleEffect(model.glassScale)
            .offset(x: model.glassOffset)
    }
}

@available(iOS 26, *)
@MainActor
final class SwiftUIGlass: GlassRig {
    let name = "SwiftUI glassEffect"
    private let model = GlassModel()

    func install(_ c: Ctx) {
        let host = c.show(GlassStageView(model: model), frame: GlassStage.frame(in: c))
        host.safeAreaRegions = []
        host.view.backgroundColor = .clear
        GlassStage.caption(c, "SwiftUI, glassEffect")
    }

    var kind: GlassKind { get { model.kind } set { model.kind = newValue } }
    var parentAlpha: CGFloat { get { model.parentAlpha } set { model.parentAlpha = newValue } }
    var parentOffset: CGPoint { get { model.parentOffset } set { model.parentOffset = newValue } }
    var wholeOffset: CGFloat { get { model.wholeOffset } set { model.wholeOffset = newValue } }
    var glassOffset: CGFloat { get { model.glassOffset } set { model.glassOffset = newValue } }
    var glassScale: CGFloat { get { model.glassScale } set { model.glassScale = newValue } }
    var glassMounted: Bool { get { model.glassMounted } set { model.glassMounted = newValue } }
    var parentMounted: Bool { get { model.parentMounted } set { model.parentMounted = newValue } }
    var neighbour: Bool { get { model.neighbour } set { model.neighbour = newValue } }
    var backdropShift: CGFloat { get { model.backdropShift } set { model.backdropShift = newValue } }

    func setEffect(_ on: Bool, seconds: Double) {
        withAnimation(.easeInOut(duration: seconds)) { model.effectOn = on }
    }
}
