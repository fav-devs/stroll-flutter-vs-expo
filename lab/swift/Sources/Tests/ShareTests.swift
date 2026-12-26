import SwiftUI
import UIKit

private let gridSide: CGFloat = 108

/// Pictures that fly from one place to another.
@MainActor
enum ShareTests {
    /// Where tile `index` lies in a grid of three.
    private static func tile(_ index: Int, _ c: Ctx) -> CGRect {
        let left = (c.size.width - gridSide * 3 - 24) / 2
        return CGRect(x: left + CGFloat(index % 3) * (gridSide + 12), y: 24 + CGFloat(index / 3) * (gridSide + 12), width: gridSide, height: gridSide)
    }

    /// Runs an animator while the frames are measured. `middle` is the moment to hold it for a picture.
    private static func fly(_ c: Ctx, _ animator: UIViewPropertyAnimator, seconds: Double, middle: Double?) async {
        let gate = Gate<Bool>()
        animator.addCompletion { _ in gate.open(true) }
        animator.startAnimation()
        var halts: [FrameClock.Halt] = []
        if let middle {
            halts.append(FrameClock.Halt(at: middle) {
                animator.pauseAnimation()
                await c.shot("middle")
                animator.continueAnimation(withTimingParameters: nil, durationFactor: 0)
            })
        }
        await c.motion(seconds, halts: halts) { _, _ in }
        _ = await gate.wait(seconds: 3, otherwise: false)
    }

    /// A grid, a detail page above it, and one image view that belongs to both.
    @MainActor
    private final class HeroScene {
        let hero = UIImageView(image: Pictures.tile(4, side: 390))
        let detail = UIView()
        let from: CGRect
        let to: CGRect

        init(_ c: Ctx) {
            from = ShareTests.tile(4, c)
            to = CGRect(x: 0, y: 0, width: c.size.width, height: c.size.width * 0.9)
            for index in 0..<12 where index != 4 {
                let view = UIImageView(image: Pictures.tiles[index])
                view.frame = ShareTests.tile(index, c)
                view.layer.cornerRadius = 16
                view.clipsToBounds = true
                c.stage.addSubview(view)
            }
            detail.frame = c.stage.bounds
            detail.backgroundColor = .systemBackground
            detail.alpha = 0
            let title = UILabel(frame: CGRect(x: 24, y: to.maxY + 20, width: c.size.width - 48, height: 34))
            title.text = "The picture's own page"
            title.font = .preferredFont(forTextStyle: .title2)
            let text = UILabel(frame: CGRect(x: 24, y: to.maxY + 60, width: c.size.width - 48, height: 90))
            text.text = "The same image view that was in the grid is now the header of this page. It was never drawn twice."
            text.numberOfLines = 0
            text.font = .preferredFont(forTextStyle: .body)
            detail.addSubview(title)
            detail.addSubview(text)
            c.stage.addSubview(detail)
            hero.contentMode = .scaleAspectFill
            hero.clipsToBounds = true
            hero.layer.cornerRadius = 16
            hero.frame = from
            c.stage.addSubview(hero)
        }

        func set(open: Bool) {
            hero.frame = open ? to : from
            hero.layer.cornerRadius = open ? 0 : 16
            detail.alpha = open ? 1 : 0
        }
    }

    static func hero(_ c: Ctx) async throws {
        c.note("one UIImageView moved by UIViewPropertyAnimator with a spring")
        let scene = HeroScene(c)
        await c.settle()
        await c.shot("start")
        for round in 0..<3 {
            for open in [true, false] {
                if c.dead { return }
                let animator = UIViewPropertyAnimator(duration: 0.5, timingParameters: UISpringTimingParameters(dampingRatio: 0.86))
                animator.addAnimations { scene.set(open: open) }
                await fly(c, animator, seconds: 0.6, middle: round == 0 && open ? 0.12 : nil)
                if round == 0, open { await c.shot("end") }
            }
        }
        await c.variant("swiftui") { c in
            c.clear()
            c.note("SwiftUI matchedGeometryEffect and withAnimation; the middle picture is taken while it moves")
            let board = Switchboard()
            c.show(HeroSwiftUI(board: board))
            await c.settle()
            await c.shot("start")
            for round in 0..<3 {
                for open in [true, false] {
                    withAnimation(.spring(response: 0.5, dampingFraction: 0.86)) { board.open = open }
                    if round == 0, open {
                        await pause(0.08)
                        await c.shot("middle")
                        await pause(0.6)
                        await c.shot("end")
                    } else {
                        await c.watch(0.7)
                    }
                }
            }
        }
    }

    static func interrupt(_ c: Ctx) async throws {
        c.note("UIView.animate(springDuration:) sent back at 40 % from where it is and with the speed it has; the place is read from the presentation layer")
        let scene = HeroScene(c)
        await c.settle()
        let layer = scene.hero.layer
        let whole = abs(scene.to.midY - scene.from.midY)
        for _ in 0..<5 {
            if c.dead { return }
            var turned = false
            var last: CGPoint?
            var speed: Double = 0
            var jump: Double = 0
            var moving = 0
            UIView.animate(springDuration: 0.55, bounce: 0.1, options: [.beginFromCurrentState]) { scene.set(open: true) }
            await c.motion(1.3) { _, dt in
                let shown = layer.presentation() ?? layer
                let place = CGPoint(x: shown.frame.midX, y: shown.frame.midY)
                if let before = last, dt > 0 {
                    let step = Double(hypot(place.x - before.x, place.y - before.y))
                    if step > 0.01 { moving += 1 }
                    // The first moving frame starts from rest, so there is no speed yet that could explain it.
                    if moving > 1 { jump = max(jump, step - speed * dt) }
                    speed = step / dt
                }
                last = place
                if !turned, abs(place.y - scene.from.midY) >= whole * 0.4 {
                    turned = true
                    UIView.animate(springDuration: 0.55, bounce: 0.1, options: [.beginFromCurrentState]) { scene.set(open: false) }
                }
            }
            if !turned { throw Stop.fail("the transition never reached 40 %") }
            c.sample("jump_pt", jump)
            await pause(0.1)
        }
    }

    static func many(_ c: Ctx) async throws {
        c.note("12 image views moved by UIViewPropertyAnimator with a spring")
        var views: [UIImageView] = []
        for index in 0..<12 {
            let view = UIImageView(image: Pictures.tiles[index])
            view.frame = tile(index, c)
            view.clipsToBounds = true
            view.layer.cornerRadius = 16
            c.stage.addSubview(view)
            views.append(view)
        }
        let width = c.size.width
        await c.settle()
        for round in 0..<3 {
            for list in [true, false] {
                if c.dead { return }
                let animator = UIViewPropertyAnimator(duration: 0.6, timingParameters: UISpringTimingParameters(dampingRatio: 0.85))
                for (index, view) in views.enumerated() {
                    let target = list
                        ? CGRect(x: index % 2 == 0 ? 20 : width - 68, y: 16 + CGFloat(index) * 54, width: 48, height: 48)
                        : tile(index, c)
                    animator.addAnimations {
                        view.frame = target
                        view.layer.cornerRadius = list ? 24 : 16
                    }
                }
                await fly(c, animator, seconds: 0.7, middle: round == 0 && list ? 0.13 : nil)
            }
        }
    }

    // MARK: The system's own

    private static func navigation(_ c: Ctx) -> (UINavigationController, UIViewController) {
        let first = UIViewController()
        first.view.backgroundColor = .systemBackground
        first.title = "First"
        let nav = UINavigationController(rootViewController: first)
        c.page.fullScreen(true)
        c.page.embed(nav)
        nav.navigationBar.layoutIfNeeded()
        let top = nav.view.safeAreaInsets.top + 60
        for index in 0..<12 {
            let view = UIImageView(image: Pictures.tiles[index])
            view.frame = tile(index, c).offsetBy(dx: 0, dy: top)
            view.clipsToBounds = true
            view.layer.cornerRadius = 16
            view.tag = 100 + index
            first.view.addSubview(view)
        }
        return (nav, first)
    }

    private static func detail(_ c: Ctx, _ image: UIImage? = nil) -> UIViewController {
        let next = UIViewController()
        next.title = "Second"
        next.view.backgroundColor = .systemBackground
        let picture = UIImageView(image: image ?? Pictures.tile(4, side: 390))
        picture.contentMode = .scaleAspectFill
        picture.clipsToBounds = true
        picture.frame = CGRect(x: 0, y: 0, width: c.size.width, height: c.size.width)
        next.view.addSubview(picture)
        return next
    }

    static func zoom(_ c: Ctx) async throws {
        guard #available(iOS 18, *) else { throw Stop.unsupported("the zoom transition needs iOS 18") }
        c.note("UIViewController.preferredTransition = .zoom")
        c.note("the middle picture is taken with the window's layer stopped; parts of the transition that UIKit drives itself may run on")
        let (nav, first) = navigation(c)
        await c.settle(0.6)
        let next = detail(c)
        next.preferredTransition = .zoom { _ in first.view.viewWithTag(104) }
        nav.pushViewController(next, animated: true)
        await c.motion(1, halts: [FrameClock.Halt(at: 0.15) { await stopped(c) }]) { _, _ in }
        await c.settle(0.6)
        await c.shot("end", whole: true)
        await c.linger(1)
        nav.popViewController(animated: true)
        await c.watch(1)
    }

    static func push(_ c: Ctx) async throws {
        c.note("UINavigationController. The motion runs in the render server, the frames are those of the main thread")
        let (nav, _) = navigation(c)
        await c.settle(0.6)
        // One clock over all rounds, with a new page each time: the frame in which a push begins counts too.
        let image = Pictures.tile(4, side: 390)
        var done = 0
        await c.motion(8) { t, _ in
            let due = min(10, Int(max(0, t - 0.5) / 0.7) + (t >= 0.5 ? 1 : 0))
            guard due > done else { return }
            done = due
            if done % 2 == 1 { nav.pushViewController(detail(c, image), animated: true) } else { nav.popViewController(animated: true) }
        }
        if c.dead { return }
        nav.pushViewController(detail(c), animated: true)
        try? await Task.sleep(nanoseconds: 120_000_000)
        await stopped(c)
        await c.settle(0.6)
        nav.popViewController(animated: true)
        await c.settle(0.6)
    }

    /// Stops the whole window for the picture of a transition that can't be paused.
    private static func stopped(_ c: Ctx) async {
        guard let layer = c.page.view.window?.layer else { return }
        LayerHold.freeze(layer)
        await c.shot("middle", whole: true)
        LayerHold.thaw(layer)
    }
}

private struct HeroSwiftUI: View {
    @ObservedObject var board: Switchboard
    @Namespace private var space

    var body: some View {
        ZStack(alignment: .top) {
            VStack(spacing: 12) {
                ForEach(0..<4, id: \.self) { row in
                    HStack(spacing: 12) {
                        ForEach(0..<3, id: \.self) { column in tile(row * 3 + column) }
                    }
                }
            }
            .padding(.top, 24)
            if board.open {
                Color(uiColor: .systemBackground)
                VStack(alignment: .leading, spacing: 20) {
                    Image(uiImage: Pictures.tiles[4])
                        .resizable()
                        .matchedGeometryEffect(id: "hero", in: space)
                        .frame(maxWidth: .infinity)
                        .aspectRatio(1.1, contentMode: .fit)
                    Text("The picture's own page").font(.title2).padding(.horizontal, 24)
                }
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    }

    @ViewBuilder
    private func tile(_ index: Int) -> some View {
        if index == 4, board.open {
            Color.clear.frame(width: gridSide, height: gridSide)
        } else {
            Image(uiImage: Pictures.tiles[index])
                .resizable()
                .matchedGeometryEffect(id: index == 4 ? "hero" : "tile\(index)", in: space)
                .frame(width: gridSide, height: gridSide)
                .clipShape(RoundedRectangle(cornerRadius: 16))
        }
    }
}
