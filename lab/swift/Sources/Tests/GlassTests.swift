import SwiftUI
import UIKit

/// The glass tests that work on one glass over the stage.
@available(iOS 26, *)
@MainActor
enum GlassTests {
    /// UIKit is the main result, because that is what the frameworks host. SwiftUI is saved beside it.
    private static func both(_ c: Ctx, _ body: @escaping @MainActor (Ctx, GlassRig) async -> Void) async {
        await one(c, UIKitGlass(), body)
        await c.variant("swiftui") { extra in await one(extra, SwiftUIGlass(), body) }
    }

    private static func one(_ c: Ctx, _ rig: GlassRig, _ body: @MainActor (Ctx, GlassRig) async -> Void) async {
        c.clear()
        rig.install(c)
        c.note(rig.name)
        await c.settle()
        await body(c, rig)
    }

    // MARK: Rest and motion

    static func still(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let kinds: [(GlassKind, String)] = [(.none, "none"), (.regular, "regular"), (.clear, "clear"), (.tinted, "tinted")]
            for (kind, phase) in kinds {
                rig.kind = kind
                await c.settle(0.5)
                await c.shot(phase, rect: GlassStage.rect(c))
                await c.linger(0.8)
            }
        }
    }

    static func move(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let rect = GlassStage.rect(c)
            await c.shot("before", rect: rect)
            let spring = Spring(response: 0.5, dampingRatio: 0.6)
            var x: Double = 0
            var speed: Double = 0
            await c.motion(3, halts: [c.hold(1.65, "middle", rect: rect)]) { t, dt in
                if dt <= 0 { return }
                let target: Double = t < 0.75 ? 120 : (t < 1.5 ? -120 : (t < 2.25 ? 120 : 0))
                spring.update(value: &x, velocity: &speed, target: target, deltaTime: dt)
                rig.glassOffset = CGFloat(x)
            }
            rig.glassOffset = 0
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }

    static func under(_ c: Ctx) async throws {
        await both(c) { c, rig in
            await c.motion(3, halts: [c.hold(1.5, "middle", rect: GlassStage.rect(c))]) { t, _ in
                rig.backdropShift = CGFloat(t * 240)
            }
        }
    }

    static func scale(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let rect = GlassStage.rect(c)
            let path: [(Double, Double)] = [(0, 1), (1, 1.6), (2, 1), (3, 0.6), (4, 1)]
            await c.motion(4, halts: [c.hold(1, "big", rect: rect), c.hold(3, "small", rect: rect)]) { t, _ in
                rig.glassScale = CGFloat(Curve.along(t, path))
            }
            rig.glassScale = 1
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }

    static func screen(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let rect = GlassStage.rect(c)
            await c.shot("before", rect: rect)
            let away = Double(c.size.width) + 40
            // Dragged, thrown off, a moment away, then back.
            let path: [(Double, Double)] = [(0, 0), (0.6, 140), (0.95, away), (1.35, away), (2, 0)]
            await c.motion(2.2, halts: [c.hold(0.55, "middle", rect: rect)]) { t, _ in
                rig.wholeOffset = CGFloat(Curve.along(t, path))
            }
            rig.wholeOffset = 0
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }

    // MARK: Fades

    private static let fadeSeconds = 0.6

    private static func fade(_ c: Ctx, _ rig: GlassRig, from: CGFloat, to: CGFloat) async {
        await c.motion(fadeSeconds, key: nil) { t, _ in
            rig.parentAlpha = from + (to - from) * CGFloat(Curve.ease(t / fadeSeconds))
        }
        rig.parentAlpha = to
    }

    private static func fadeTest(_ c: Ctx, low: CGFloat, phase: String) async {
        await both(c) { c, rig in
            c.note("the parent's opacity is set on every frame")
            let rect = GlassStage.rect(c)
            await c.shot("before", rect: rect)
            await fade(c, rig, from: 1, to: low)
            await c.settle()
            await c.shot(phase, rect: rect)
            await fade(c, rig, from: low, to: 1)
            await c.settle(0.6)
            await c.shot("after", rect: rect)
            await c.linger()
        }
        await c.variant("coreanimation") { c in
            c.clear()
            let rig = UIKitGlass()
            rig.install(c)
            c.note(rig.name)
            c.note("the parent's opacity is animated by one UIView.animate each way")
            let rect = GlassStage.rect(c)
            await c.settle()
            await c.shot("before", rect: rect)
            rig.fadeParent(to: low, seconds: fadeSeconds)
            await c.settle(fadeSeconds + 0.35)
            await c.shot(phase, rect: rect)
            rig.fadeParent(to: 1, seconds: fadeSeconds)
            await c.settle(fadeSeconds + 0.6)
            await c.shot("after", rect: rect)
            await c.linger()
        }
    }

    static func fadeHalf(_ c: Ctx) async throws { await fadeTest(c, low: 0.5, phase: "half") }
    static func fadeOut(_ c: Ctx) async throws { await fadeTest(c, low: 0, phase: "gone") }
    static func fadeFloor(_ c: Ctx) async throws { await fadeTest(c, low: 0.02, phase: "gone") }

    static func fadeEffect(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let rect = GlassStage.rect(c)
            await c.shot("before", rect: rect)
            rig.setEffect(false, seconds: fadeSeconds)
            await c.settle(fadeSeconds + 0.35)
            await c.shot("gone", rect: rect)
            rig.setEffect(true, seconds: fadeSeconds)
            await c.settle(fadeSeconds + 0.6)
            await c.shot("after", rect: rect)
            await c.linger()
        }
    }

    static func mountFaded(_ c: Ctx) async throws {
        await both(c) { c, rig in
            c.note("the parent's opacity is set on every frame")
            rig.parentMounted = false
            rig.parentAlpha = 0
            await c.settle()
            rig.parentMounted = true
            await fade(c, rig, from: 0, to: 1)
            await c.settle(0.6)
            await c.shot("after", rect: GlassStage.rect(c))
            await c.linger()
        }
        await c.variant("coreanimation") { c in
            c.clear()
            let rig = UIKitGlass()
            rig.install(c)
            c.note(rig.name)
            c.note("the fade is one UIView.animate")
            rig.parentMounted = false
            rig.parentAlpha = 0
            await c.settle()
            rig.parentMounted = true
            rig.fadeParent(to: 1, seconds: fadeSeconds)
            await c.settle(fadeSeconds + 0.6)
            await c.shot("after", rect: GlassStage.rect(c))
            await c.linger()
        }
    }

    static func remount(_ c: Ctx) async throws {
        await both(c) { c, rig in
            let rect = GlassStage.rect(c)
            await c.shot("before", rect: rect)
            for _ in 0..<5 {
                rig.neighbour = true
                await c.settle(0.15)
                rig.neighbour = false
                await c.settle(0.15)
                rig.glassMounted = false
                await c.settle(0.15)
                rig.glassMounted = true
                await c.settle(0.2)
            }
            await c.settle()
            await c.shot("after", rect: rect)
        }
    }
}
