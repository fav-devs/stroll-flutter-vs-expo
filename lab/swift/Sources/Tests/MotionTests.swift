import SwiftUI
import UIKit

/// 2500 squares on circles, the same places for views, Canvas and Metal.
struct Orbits {
    let x: [Double]
    let y: [Double]
    let radius: [Double]
    let speed: [Double]
    let phase: [Double]
    static let most = 2500

    init(_ size: CGSize) {
        var random = Generator()
        var x: [Double] = [], y: [Double] = [], radius: [Double] = [], speed: [Double] = [], phase: [Double] = []
        for _ in 0..<Orbits.most {
            x.append(30 + random.unit() * (Double(size.width) - 60))
            y.append(30 + random.unit() * (Double(size.height) - 90))
            radius.append(8 + random.unit() * 22)
            speed.append(1.5 + random.unit() * 3)
            phase.append(random.unit() * 2 * Double.pi)
        }
        self.x = x
        self.y = y
        self.radius = radius
        self.speed = speed
        self.phase = phase
    }

    @inline(__always)
    func place(_ i: Int, _ t: Double) -> CGPoint {
        let a = phase[i] + t * speed[i]
        return CGPoint(x: x[i] + cos(a) * radius[i], y: y[i] + sin(a) * radius[i])
    }
}

@MainActor
final class TimeModel: ObservableObject {
    @Published var time: Double = 0
    @Published var count = 0
}

@MainActor
enum MotionTests {
    private static let steps = [100, 400, 1000, 2500]

    /// Two seconds per step, with a picture in the middle of the step of 1000.
    private static func stepped(_ c: Ctx, prepare: (Int) -> Void, _ draw: @escaping (Int, Double) -> Void) async {
        for count in steps {
            if c.dead { return }
            prepare(count)
            await c.settle(0.2)
            let halts = count == 1000 ? [c.hold(1, "1000")] : []
            await c.motion(2, key: "\(count)", halts: halts) { t, _ in draw(count, t) }
        }
    }

    static func views(_ c: Ctx) async throws {
        c.note("UIView with cornerRadius 3, center set on every frame")
        let orbits = Orbits(c.size)
        var views: [UIView] = []
        await stepped(c, prepare: { count in
            while views.count < count {
                let view = UIView(frame: CGRect(x: 0, y: 0, width: 12, height: 12))
                view.backgroundColor = Look.palette[views.count % 8]
                view.layer.cornerRadius = 3
                view.center = orbits.place(views.count, 0)
                c.stage.addSubview(view)
                views.append(view)
            }
        }, { count, t in
            for i in 0..<count { views[i].center = orbits.place(i, t) }
        })
        await c.variant("swiftui") { c in
            c.clear()
            c.note("RoundedRectangle views in a ForEach, offset set on every frame")
            let model = TimeModel()
            c.show(SquareViews(model: model, orbits: orbits))
            await stepped(c, prepare: { model.count = $0 }, { _, t in model.time = t })
        }
    }

    static func canvas(_ c: Ctx) async throws {
        c.note("Metal, one instanced draw call with a rounded-square shader")
        let orbits = Orbits(c.size)
        let metal = try MetalStage.make(frame: c.stage.bounds, program: .items, room: Orbits.most)
        c.stage.addSubview(metal)
        let colors = Paint.palette
        await stepped(c, prepare: { _ in }, { count, t in
            metal.draw(count: count, time: t) { items in
                for i in 0..<count {
                    let p = orbits.place(i, t)
                    items[i] = MetalItem(place: SIMD2<Float>(Float(p.x), Float(p.y)), size: 12, round: 3, color: colors[i % 8])
                }
            }
        })
        await c.variant("swiftui") { c in
            c.clear()
            c.note("SwiftUI Canvas")
            let model = TimeModel()
            c.show(SquareCanvas(model: model, orbits: orbits))
            await stepped(c, prepare: { model.count = $0 }, { _, t in model.time = t })
        }
    }

    static func springs(_ c: Ctx) async throws {
        c.note("60 UIViews, SwiftUI's Spring type worked out on every frame, so that the speed is kept")
        var random = Generator()
        let size = c.size
        var views: [UIView] = []
        var springs: [Spring] = []
        for index in 0..<60 {
            let side = CGFloat(18 + random.next() % 22)
            let view = UIView(frame: CGRect(x: 0, y: 0, width: side, height: side))
            view.backgroundColor = Look.palette[index % 8].withAlphaComponent(0.85)
            view.layer.cornerRadius = side / 2
            view.center = CGPoint(x: size.width / 2, y: size.height / 2)
            c.stage.addSubview(view)
            views.append(view)
            springs.append(Spring(response: 0.35 + 0.012 * Double(index), dampingRatio: 0.7))
        }
        var targets: [CGPoint] = []
        for _ in 0..<11 {
            targets.append(CGPoint(x: 50 + random.unit() * (Double(size.width) - 100), y: 60 + random.unit() * (Double(size.height) - 180)))
        }
        var x = [Double](repeating: Double(size.width / 2), count: 60)
        var y = [Double](repeating: Double(size.height / 2), count: 60)
        var vx = [Double](repeating: 0, count: 60)
        var vy = [Double](repeating: 0, count: 60)
        await c.motion(4, halts: [c.hold(2.1, "middle")]) { t, dt in
            if dt <= 0 { return }
            let target = targets[min(10, Int(t / 0.4))]
            for i in 0..<60 {
                springs[i].update(value: &x[i], velocity: &vx[i], target: Double(target.x), deltaTime: dt)
                springs[i].update(value: &y[i], velocity: &vy[i], target: Double(target.y), deltaTime: dt)
                views[i].center = CGPoint(x: x[i], y: y[i])
            }
        }
    }

    static func combine(_ c: Ctx) async throws {
        c.note("one UIView, five of SwiftUI's Spring worked out on every frame")
        let card = UIView(frame: CGRect(x: 0, y: 0, width: 160, height: 200))
        let middle = CGPoint(x: c.size.width / 2, y: c.size.height / 2 - 20)
        card.center = middle
        c.stage.addSubview(card)
        // x, y, turn, scale, corner radius, red, green, blue. Each kind has its own spring.
        let kinds: [Spring] = [
            Spring(response: 0.5, dampingRatio: 0.7), Spring(response: 0.5, dampingRatio: 0.7),
            Spring(response: 0.7, dampingRatio: 0.55), Spring(response: 0.4, dampingRatio: 0.6),
            Spring(response: 0.6, dampingRatio: 0.9), Spring(response: 0.8, dampingRatio: 1),
            Spring(response: 0.8, dampingRatio: 1), Spring(response: 0.8, dampingRatio: 1),
        ]
        let goals: [[Double]] = [
            [90, -120, 0.6, 1.25, 80, 0.36, 0.24, 0.96], [-90, 100, -0.8, 0.7, 12, 1, 0.35, 0.16],
            [70, 120, 1.4, 1.1, 40, 0.11, 0.55, 0.97], [-80, -110, -0.3, 0.8, 70, 0.76, 0.94, 0.27],
        ]
        var now: [Double] = [0, 0, 0, 1, 24, 0.36, 0.24, 0.96]
        var speed = [Double](repeating: 0, count: 8)
        await c.motion(4, halts: [c.hold(2.15, "middle")]) { t, dt in
            if dt <= 0 { return }
            let goal = goals[Int(t / 0.5) % goals.count]
            for i in 0..<8 { kinds[i].update(value: &now[i], velocity: &speed[i], target: goal[i], deltaTime: dt) }
            card.center = CGPoint(x: Double(middle.x) + now[0], y: Double(middle.y) + now[1])
            card.transform = CGAffineTransform(rotationAngle: CGFloat(now[2])).scaledBy(x: CGFloat(now[3]), y: CGFloat(now[3]))
            card.layer.cornerRadius = CGFloat(max(0, now[4]))
            card.backgroundColor = UIColor(red: CGFloat(now[5]), green: CGFloat(now[6]), blue: CGFloat(now[7]), alpha: 1)
        }
    }

    static func path(_ c: Ctx) async throws {
        c.note("CAShapeLayer, a path of 200 points built on every frame")
        let shape = CAShapeLayer()
        shape.frame = c.stage.bounds
        shape.fillColor = Look.accent.cgColor
        c.stage.layer.addSublayer(shape)
        let middle = CGPoint(x: c.size.width / 2, y: c.size.height / 2 - 20)
        await c.motion(3, halts: [c.hold(0.75, "middle")]) { t, _ in
            let part = 0.5 - 0.5 * cos(t / 3 * 2 * Double.pi)
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            shape.path = star(middle, part)
            CATransaction.commit()
        }
        shape.removeFromSuperlayer()
    }

    /// A star at 0, a circle at 1.
    static func star(_ middle: CGPoint, _ part: Double) -> CGPath {
        let path = CGMutablePath()
        for i in 0..<200 {
            let a = Double(i) / 200 * 2 * Double.pi - Double.pi / 2
            let phase = (Double(i) / 200 * 5).truncatingRemainder(dividingBy: 1)
            let spike = 150 - 90 * (1 - abs(phase * 2 - 1))
            let r = spike + (130 - spike) * part
            let point = CGPoint(x: Double(middle.x) + cos(a) * r, y: Double(middle.y) + sin(a) * r)
            if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        path.closeSubpath()
        return path
    }

    static func merge(_ c: Ctx) async throws {
        c.note("metaballs in a Metal fragment shader")
        let metal = try MetalStage.make(frame: c.stage.bounds, program: .blob)
        c.stage.addSubview(metal)
        await c.motion(4, halts: [c.hold(2, "middle")]) { t, _ in metal.drawFull(time: t) }
    }

    static func busy(_ c: Ctx) async throws {
        c.note("the square turns by a CABasicAnimation, which runs in the render server and stays smooth; the frames are those of the main thread and show how often it was blocked")
        let square = UIView(frame: CGRect(x: c.size.width / 2 - 50, y: c.size.height / 2 - 70, width: 100, height: 100))
        square.backgroundColor = Look.accent
        square.layer.cornerRadius = 20
        c.stage.addSubview(square)
        spin(square)
        var next: Double = 0.1
        await c.motion(4) { t, _ in
            if t < next { return }
            next = t + 0.1
            let start = clockNow()
            while milliseconds(since: start) < 30 {}
        }
    }

    static func spin(_ view: UIView) {
        let turn = CABasicAnimation(keyPath: "transform.rotation.z")
        turn.fromValue = 0
        turn.toValue = Double.pi * 2
        turn.duration = 1
        turn.repeatCount = .infinity
        view.layer.add(turn, forKey: "spin")
    }

    static func text(_ c: Ctx) async throws {
        c.note("200 UILabels, text set on every frame")
        var labels: [UILabel] = []
        let across = 8
        let wide = c.size.width / CGFloat(across)
        let tall = min(26, (c.size.height - 50) / 25)
        for i in 0..<200 {
            let label = UILabel(frame: CGRect(x: CGFloat(i % across) * wide, y: 8 + CGFloat(i / across) * tall, width: wide, height: tall))
            label.font = .monospacedDigitSystemFont(ofSize: 12, weight: .medium)
            label.textAlignment = .center
            c.stage.addSubview(label)
            labels.append(label)
        }
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            let base = Int(t * 1000)
            for i in 0..<200 { labels[i].text = String(base + i * 37) }
        }
    }
}

/// The palette as Metal colors.
enum Paint {
    static let palette: [SIMD4<Float>] = Look.palette.map { color in
        var r: CGFloat = 0, g: CGFloat = 0, b: CGFloat = 0, a: CGFloat = 0
        color.getRed(&r, green: &g, blue: &b, alpha: &a)
        return SIMD4<Float>(Float(r), Float(g), Float(b), 1)
    }
}

private struct SquareViews: View {
    @ObservedObject var model: TimeModel
    let orbits: Orbits

    var body: some View {
        ZStack(alignment: .topLeading) {
            Color.clear
            ForEach(0..<model.count, id: \.self) { i in
                RoundedRectangle(cornerRadius: 3)
                    .fill(Color(uiColor: Look.palette[i % 8]))
                    .frame(width: 12, height: 12)
                    .offset(offset(i))
            }
        }
    }

    private func offset(_ i: Int) -> CGSize {
        let p = orbits.place(i, model.time)
        return CGSize(width: p.x - 6, height: p.y - 6)
    }
}

private struct SquareCanvas: View {
    @ObservedObject var model: TimeModel
    let orbits: Orbits

    var body: some View {
        Canvas { context, _ in
            for color in 0..<8 {
                var path = Path()
                var i = color
                while i < model.count {
                    let p = orbits.place(i, model.time)
                    path.addRoundedRect(in: CGRect(x: p.x - 6, y: p.y - 6, width: 12, height: 12), cornerSize: CGSize(width: 3, height: 3))
                    i += 8
                }
                context.fill(path, with: .color(Color(uiColor: Look.palette[color])))
            }
        }
    }
}
