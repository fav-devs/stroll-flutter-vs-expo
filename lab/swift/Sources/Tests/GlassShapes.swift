import SwiftUI
import UIKit

/// The glass tests with a shape of their own: sheet, list, clip, two that merge, one that changes, many, dark, touch.
@available(iOS 26, *)
@MainActor
enum GlassShapes {
    private static func stage(_ c: Ctx, caption: String) -> UIView {
        c.clear()
        let view = UIView(frame: GlassStage.frame(in: c))
        c.stage.addSubview(view)
        GlassStage.caption(c, caption)
        return view
    }

    private static func swiftUIStage<V: View>(_ c: Ctx, _ view: V) -> UIHostingController<V> {
        c.clear()
        let host = c.show(view, frame: GlassStage.frame(in: c))
        host.safeAreaRegions = []
        host.view.backgroundColor = .clear
        GlassStage.caption(c, "SwiftUI, glassEffect")
        c.note("SwiftUI glassEffect")
        return host
    }

    // MARK: Sheet

    private static let sheetPath: [(Double, Double)] = [(0, 420), (0.5, 0), (0.8, 0), (1.3, 150), (1.6, 150), (2.1, 0)]

    static func sheet(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        base.addSubview(StripesView(frame: base.bounds))
        c.note("UIGlassEffect in a UIView sheet moved on every frame; the sheet itself is white at 25 %")
        let sheet = UIView(frame: CGRect(x: 0, y: 120, width: 360, height: 300))
        sheet.backgroundColor = UIColor.white.withAlphaComponent(0.25)
        sheet.layer.cornerRadius = 28
        sheet.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner]
        sheet.addSubview(Glass26.view(.regular, frame: CGRect(x: 60, y: 30, width: 240, height: 120), radius: GlassStage.radius))
        base.clipsToBounds = true
        base.addSubview(sheet)
        let rect = GlassStage.rect(c)
        await c.motion(2.3, halts: [c.hold(1.4, "middle", rect: rect)]) { t, _ in
            sheet.transform = CGAffineTransform(translationX: 0, y: CGFloat(Curve.along(t, sheetPath)))
        }
        sheet.transform = .identity
        await c.settle()
        await c.shot("after", rect: rect)

        await c.variant("swiftui") { c in
            let model = GlassModel()
            model.parentOffset = CGPoint(x: 0, y: 420)
            _ = swiftUIStage(c, SheetGlass(model: model))
            await c.settle()
            await c.motion(2.3, halts: [c.hold(1.4, "middle", rect: rect)]) { t, _ in
                model.parentOffset = CGPoint(x: 0, y: Curve.along(t, sheetPath))
            }
            model.parentOffset = .zero
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }

    // MARK: List

    static func scroll(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        base.addSubview(StripesView(frame: base.bounds))
        c.note("40 UIVisualEffectViews with UIGlassEffect in a UIScrollView")
        let list = UIScrollView(frame: base.bounds)
        list.contentSize = CGSize(width: 360, height: 40 * 88)
        list.contentInsetAdjustmentBehavior = .never
        for row in 0..<40 {
            let glass = Glass26.view(.regular, frame: CGRect(x: 24, y: CGFloat(row) * 88 + 12, width: 312, height: 64), radius: 32)
            let label = UILabel(frame: CGRect(x: 24, y: 0, width: 260, height: 64))
            label.text = "Row \(row + 1)"
            label.font = .preferredFont(forTextStyle: .headline)
            glass.contentView.addSubview(label)
            list.addSubview(glass)
        }
        base.addSubview(list)
        let rect = GlassStage.rect(c)
        await c.settle()
        await c.scroll(list, by: 3000, seconds: 3, halts: [c.hold(1.5, "middle", rect: rect)])
        await c.settle()
        await c.shot("after", rect: rect)

        await c.variant("swiftui") { c in
            let host = swiftUIStage(c, ListGlass())
            await c.settle(0.6)
            guard let list = findScrollView(in: host.view) else { throw Stop.fail("the scroll view was not found") }
            await c.scroll(list, by: 3000, seconds: 3, halts: [c.hold(1.5, "middle", rect: rect)])
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }

    // MARK: Clip

    static func clip(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        base.addSubview(StripesView(frame: base.bounds))
        let round = UIView(frame: CGRect(x: 40, y: 130, width: 280, height: 160))
        round.layer.cornerRadius = 48
        round.clipsToBounds = true
        round.layer.borderWidth = 2
        round.layer.borderColor = UIColor.white.cgColor
        round.addSubview(Glass26.view(.regular, frame: CGRect(x: 20, y: 20, width: 240, height: 120), radius: GlassStage.radius))
        base.addSubview(round)
        c.note("UIGlassEffect inside a UIView with cornerRadius 48 and clipsToBounds")
        await c.settle(0.5)
        await c.shot("show", rect: GlassStage.rect(c))
        await c.linger()

        await c.variant("swiftui") { c in
            _ = swiftUIStage(c, ClipGlass())
            await c.settle(0.5)
            await c.shot("show", rect: GlassStage.rect(c))
        }
    }

    // MARK: Two that merge

    private static let mergePath: [(Double, Double)] = [(0, 220), (0.4, 220), (1.4, 108), (2.4, 0), (2.8, 0), (4, 220)]

    static func merge(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassContainerEffect")
        base.addSubview(StripesView(frame: base.bounds))
        let effect = UIGlassContainerEffect()
        effect.spacing = 40
        let container = UIVisualEffectView(effect: effect)
        container.frame = base.bounds
        let left = Glass26.view(.regular, frame: CGRect(x: 0, y: 0, width: 100, height: 100), radius: 50)
        let right = Glass26.view(.regular, frame: CGRect(x: 0, y: 0, width: 100, height: 100), radius: 50)
        container.contentView.addSubview(left)
        container.contentView.addSubview(right)
        base.addSubview(container)
        c.note("UIGlassContainerEffect with spacing 40")
        let place: (Double) -> Void = { gap in
            left.center = CGPoint(x: 180 - gap / 2, y: 210)
            right.center = CGPoint(x: 180 + gap / 2, y: 210)
        }
        place(220)
        await runMerge(c, place)

        await c.variant("swiftui") { c in
            let model = GlassModel()
            model.glassOffset = 220
            _ = swiftUIStage(c, MergeGlass(model: model))
            c.note("GlassEffectContainer with spacing 40")
            await runMerge(c) { model.glassOffset = CGFloat($0) }
        }
    }

    private static func runMerge(_ c: Ctx, _ place: @escaping (Double) -> Void) async {
        let rect = GlassStage.rect(c)
        await c.settle()
        await c.shot("apart", rect: rect)
        await c.motion(4, halts: [c.hold(1.4, "touching", rect: rect), c.hold(2.6, "one", rect: rect)]) { t, _ in
            place(Curve.along(t, mergePath))
        }
    }

    // MARK: One that changes

    static func morph(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        base.addSubview(StripesView(frame: base.bounds))
        let glass = Glass26.view(.regular, frame: CGRect(x: 140, y: 170, width: 80, height: 80), radius: 40)
        glass.cornerConfiguration = .capsule()
        let row = UIStackView()
        row.distribution = .fillEqually
        row.frame = CGRect(x: 0, y: 0, width: 280, height: 80)
        for name in ["heart.fill", "bookmark.fill", "square.and.arrow.up"] {
            let button = UIButton(type: .system)
            button.setImage(UIImage(systemName: name), for: .normal)
            button.tintColor = .label
            row.addArrangedSubview(button)
        }
        let plus = UIImageView(image: UIImage(systemName: "plus"))
        plus.tintColor = .label
        plus.contentMode = .center
        glass.contentView.addSubview(row)
        glass.contentView.addSubview(plus)
        glass.contentView.clipsToBounds = true
        base.addSubview(glass)
        c.note("bounds of one UIVisualEffectView changed on every frame, buttons faded in")
        let rect = GlassStage.rect(c)
        let set: (Double) -> Void = { part in
            let width = 80 + 200 * CGFloat(part)
            glass.frame = CGRect(x: 180 - width / 2, y: 170, width: width, height: 80)
            row.center = CGPoint(x: width / 2, y: 40)
            row.alpha = CGFloat(max(0, part * 2 - 1))
            plus.frame = CGRect(x: 0, y: 0, width: width, height: 80)
            plus.alpha = CGFloat(max(0, 1 - part * 2))
        }
        set(0)
        await c.settle()
        await c.shot("small", rect: rect)
        await c.motion(0.6, key: nil, halts: [c.hold(0.3, "middle", rect: rect)]) { t, _ in set(Curve.ease(t / 0.6)) }
        set(1)
        await c.settle()
        await c.shot("wide", rect: rect)
        await c.linger()

        await c.variant("swiftui") { c in
            let model = GlassModel()
            _ = swiftUIStage(c, MorphGlass(model: model))
            c.note("GlassEffectContainer and glassEffectID, withAnimation over 3 s; the middle picture is taken while it moves")
            await c.settle()
            await c.shot("small", rect: rect)
            withAnimation(.linear(duration: 3)) { model.effectOn = false }
            await pause(1.2)
            await c.shot("middle", rect: rect)
            await pause(2.2)
            await c.shot("wide", rect: rect)
        }
    }

    // MARK: Many

    static func many(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        let stripes = StripesView(frame: base.bounds)
        base.addSubview(stripes)
        c.note("separate UIVisualEffectViews, without a container")
        let rect = GlassStage.rect(c)
        for count in [4, 16, 36] {
            let layer = UIView(frame: base.bounds)
            for index in 0..<count {
                layer.addSubview(Glass26.view(.regular, frame: ManyGlass.frame(index, of: count), radius: 14))
            }
            base.addSubview(layer)
            await c.settle()
            let halts = count == 36 ? [c.hold(1, "36", rect: rect)] : []
            await c.motion(2, key: "\(count)", halts: halts) { t, _ in stripes.shift = CGFloat(t * 240) }
            if count != 36 || !c.byHand { layer.removeFromSuperview() }
        }

        await c.variant("swiftui") { c in
            let model = GlassModel()
            let counter = ManyGlass.Counter()
            _ = swiftUIStage(c, ManyGlass(model: model, counter: counter))
            for count in [4, 16, 36] {
                counter.count = count
                await c.settle()
                let halts = count == 36 ? [c.hold(1, "36", rect: rect)] : []
                await c.motion(2, key: "\(count)", halts: halts) { t, _ in model.backdropShift = CGFloat(t * 240) }
            }
        }
    }

    // MARK: Dark

    static func dark(_ c: Ctx) async throws {
        let base = stage(c, caption: "UIKit, UIGlassEffect")
        let rect = GlassStage.rect(c)
        let glass = Glass26.view(.regular, frame: GlassStage.glass, radius: GlassStage.radius)
        let label = UILabel(frame: CGRect(x: 0, y: 0, width: 240, height: 120))
        label.text = "Readable?"
        label.textAlignment = .center
        label.font = .preferredFont(forTextStyle: .title2)
        label.textColor = .label
        glass.contentView.addSubview(label)
        base.addSubview(glass)
        c.note("UILabel with the color label in the glass's contentView; backdrop #111114, then #FFFFFF")
        base.backgroundColor = Look.hex(0x111114)
        await c.settle(0.9)
        await c.shot("dark", rect: rect)
        await c.linger()
        base.backgroundColor = .white
        await c.settle(0.9)
        await c.shot("light", rect: rect)
        await c.linger()

        await c.variant("swiftui") { c in
            let model = GlassModel()
            _ = swiftUIStage(c, DarkGlass(model: model))
            await c.settle(0.9)
            await c.shot("dark", rect: rect)
            await c.linger()
            model.effectOn = false
            await c.settle(0.9)
            await c.shot("light", rect: rect)
        }
    }

    // MARK: Touch

    static func touch(_ c: Ctx) async throws {
        let base = stage(c, caption: "Above UIKit, below SwiftUI. Press, hold and drag.")
        base.addSubview(StripesView(frame: base.bounds))
        base.addSubview(Glass26.view(.regular, frame: CGRect(x: 60, y: 60, width: 240, height: 120), radius: 32, interactive: true))
        let host = c.show(TouchGlass { c.status = "look" }, frame: CGRect(x: base.frame.minX, y: base.frame.minY + 210, width: 360, height: 210))
        host.safeAreaRegions = []
        host.view.backgroundColor = .clear
        c.note("UIGlassEffect.isInteractive and Glass.interactive()")
        await c.page.untilClosed()
        c.status = "look"
    }
}
