import UIKit

/// Things that cost the graphics chip. The clock runs on the main thread, so a slow render server shows only partly.
@MainActor
enum GPUTests {
    private static let caveat = "the frames are those of the main thread; the render server draws on its own and may drop more"

    static func blur(_ c: Ctx) async throws {
        c.note("UIVisualEffectView with systemThinMaterial; every blur is full width and 160 high, evenly spread, overlapping from 8 on")
        c.note(caveat)
        let size = c.size
        let picture = UIImageView(image: Pictures.tile(5, side: 390))
        let second = UIImageView(image: Pictures.tile(2, side: 390))
        picture.frame = CGRect(x: 0, y: 0, width: 390, height: 390)
        second.frame = CGRect(x: 0, y: 380, width: 390, height: 390)
        c.stage.addSubview(picture)
        c.stage.addSubview(second)
        for count in [1, 4, 8] {
            if c.dead { return }
            let holder = UIView(frame: c.stage.bounds)
            let space = count > 1 ? (size.height - 160) / CGFloat(count - 1) : 0
            for i in 0..<count {
                let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterial))
                blur.frame = CGRect(x: 0, y: CGFloat(i) * space, width: size.width, height: 160)
                holder.addSubview(blur)
            }
            c.stage.addSubview(holder)
            await c.settle(0.2)
            let halts = count == 4 ? [c.hold(1, "4")] : []
            await c.motion(2, key: "\(count)", halts: halts) { t, _ in
                let x = CGFloat(sin(t * 3) * 80)
                let y = CGFloat(cos(t * 3) * 60)
                picture.transform = CGAffineTransform(translationX: x, y: y)
                second.transform = CGAffineTransform(translationX: -x, y: -y)
            }
            holder.removeFromSuperview()
        }
    }

    /// `count` places spread over the stage, each with a little circle to move on.
    private static func spread(_ c: Ctx, _ count: Int, across: Int, size: CGSize, _ make: (Int) -> UIView) -> [(view: UIView, home: CGPoint)] {
        let rows = (count + across - 1) / across
        let cell = CGSize(width: c.size.width / CGFloat(across), height: (c.size.height - 30) / CGFloat(rows))
        return (0..<count).map { i in
            let view = make(i)
            view.frame = CGRect(origin: .zero, size: size)
            let home = CGPoint(x: (CGFloat(i % across) + 0.5) * cell.width, y: (CGFloat(i / across) + 0.5) * cell.height)
            view.center = home
            c.stage.addSubview(view)
            return (view, home)
        }
    }

    static func shadow(_ c: Ctx) async throws {
        c.note("CALayer shadow with shadowRadius 12 (a 24-point blur) and a shadowPath")
        c.note(caveat)
        let size = CGSize(width: 48, height: 48)
        let cards = spread(c, 60, across: 6, size: size) { _ in
            let view = UIView()
            view.backgroundColor = .secondarySystemBackground
            view.layer.cornerRadius = 12
            view.layer.shadowColor = UIColor.black.cgColor
            view.layer.shadowOpacity = 0.35
            view.layer.shadowRadius = 12
            view.layer.shadowOffset = CGSize(width: 0, height: 6)
            view.layer.shadowPath = UIBezierPath(roundedRect: CGRect(x: 0, y: 0, width: 48, height: 48), cornerRadius: 12).cgPath
            return view
        }
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            for (i, card) in cards.enumerated() {
                let a = t * 3 + Double(i)
                card.view.center = CGPoint(x: Double(card.home.x) + cos(a) * 12, y: Double(card.home.y) + sin(a) * 12)
            }
        }
    }

    static func mask(_ c: Ctx) async throws {
        c.note("CAShapeLayer as the layer's mask on every picture, half rounded and half star-shaped, turned on every frame")
        c.note(caveat)
        let size = CGSize(width: 84, height: 84)
        let cards = spread(c, 20, across: 4, size: size) { i in
            let view = UIImageView(image: Pictures.tiles[i])
            let shape = CAShapeLayer()
            shape.path = i % 2 == 0
                ? UIBezierPath(roundedRect: CGRect(origin: .zero, size: size), cornerRadius: 28).cgPath
                : star(size)
            view.layer.mask = shape
            return view
        }
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            for (i, card) in cards.enumerated() {
                card.view.transform = CGAffineTransform(rotationAngle: CGFloat(t * 2 + Double(i)))
            }
        }
    }

    private static func star(_ size: CGSize) -> CGPath {
        let path = UIBezierPath()
        for i in 0..<10 {
            let a = Double(i) / 10 * 2 * Double.pi - Double.pi / 2
            let r = Double(size.width) / 2 * (i % 2 == 0 ? 1 : 0.5)
            let point = CGPoint(x: Double(size.width) / 2 + cos(a) * r, y: Double(size.height) / 2 + sin(a) * r)
            if i == 0 { path.move(to: point) } else { path.addLine(to: point) }
        }
        path.close()
        return path.cgPath
    }

    static func gradient(_ c: Ctx) async throws {
        c.note("CAGradientLayer, start and end point set on every frame")
        c.note(caveat)
        let size = CGSize(width: 66, height: 88)
        var layers: [CAGradientLayer] = []
        _ = spread(c, 30, across: 5, size: size) { i in
            let view = UIView()
            let layer = CAGradientLayer()
            layer.frame = CGRect(origin: .zero, size: size)
            layer.cornerRadius = 16
            layer.colors = [Look.palette[i % 8].cgColor, Look.palette[(i + 2) % 8].cgColor, Look.palette[(i + 5) % 8].cgColor]
            view.layer.addSublayer(layer)
            layers.append(layer)
            return view
        }
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            CATransaction.begin()
            CATransaction.setDisableActions(true)
            for (i, layer) in layers.enumerated() {
                let a = t * 2.5 + Double(i) * 0.3
                layer.startPoint = CGPoint(x: 0.5 + cos(a) * 0.5, y: 0.5 + sin(a) * 0.5)
                layer.endPoint = CGPoint(x: 0.5 - cos(a) * 0.5, y: 0.5 - sin(a) * 0.5)
            }
            CATransaction.commit()
        }
    }

    static func overdraw(_ c: Ctx) async throws {
        c.note("UIViews as big as the stage, each 4 % opaque, moved on every frame")
        c.note(caveat)
        var layers: [UIView] = []
        for count in [20, 60] {
            if c.dead { return }
            while layers.count < count {
                let view = UIView(frame: c.stage.bounds)
                view.backgroundColor = Look.palette[layers.count % 8].withAlphaComponent(0.04)
                c.stage.addSubview(view)
                layers.append(view)
            }
            await c.settle(0.2)
            await c.motion(2, key: "\(count)") { t, _ in
                for (i, view) in layers.enumerated() {
                    let a = t * 2 + Double(i)
                    view.transform = CGAffineTransform(translationX: CGFloat(cos(a) * 30), y: CGFloat(sin(a) * 30))
                }
            }
        }
    }

    static func shader(_ c: Ctx) async throws {
        c.note("Metal fragment shader over the whole stage, compiled when the app runs")
        let metal = try MetalStage.make(frame: c.stage.bounds, program: .plasma)
        c.stage.addSubview(metal)
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in metal.drawFull(time: t) }
    }

    static func flip(_ c: Ctx) async throws {
        c.note("CATransform3D with perspective on a front and a back layer that hide their backs")
        c.note(caveat)
        let size = CGSize(width: 72, height: 96)
        let cards = spread(c, 20, across: 4, size: size) { i in
            let view = UIView()
            for side in 0..<2 {
                let face = UIView(frame: CGRect(origin: .zero, size: size))
                face.layer.cornerRadius = 12
                face.layer.isDoubleSided = false
                face.backgroundColor = side == 0 ? Look.palette[i % 8] : .systemGray
                let label = UILabel(frame: face.bounds)
                label.text = side == 0 ? "\(i + 1)" : "Back"
                label.textColor = .white
                label.textAlignment = .center
                label.font = .systemFont(ofSize: 20, weight: .bold)
                face.addSubview(label)
                view.addSubview(face)
            }
            return view
        }
        await c.motion(3, halts: [c.hold(1.3, "middle")]) { t, _ in
            for (i, card) in cards.enumerated() {
                var base = CATransform3DIdentity
                base.m34 = -1 / 500
                let a = CGFloat(t * 3 + Double(i) * 0.25)
                card.view.subviews[0].layer.transform = CATransform3DRotate(base, a, 0, 1, 0)
                card.view.subviews[1].layer.transform = CATransform3DRotate(base, a + CGFloat.pi, 0, 1, 0)
            }
        }
    }

    static func particles(_ c: Ctx) async throws {
        c.note("Metal, 3000 squares in one instanced draw call, places worked out in Swift on every frame")
        let metal = try MetalStage.make(frame: c.stage.bounds, program: .items, room: 3000)
        c.stage.addSubview(metal)
        var random = Generator()
        let seeds: [(x: Float, start: Float, speed: Float, size: Float)] = (0..<3000).map { _ in
            (Float(random.unit()), Float(random.unit()), Float(0.35 + random.unit() * 0.5), Float(2 + random.unit() * 5))
        }
        let wide = Float(c.size.width)
        let tall = Float(c.size.height)
        let colors = Paint.palette
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            metal.draw(count: 3000, time: t) { items in
                for i in 0..<3000 {
                    let seed = seeds[i]
                    let life = (seed.start + Float(t) * seed.speed).truncatingRemainder(dividingBy: 1)
                    var color = colors[i % 8]
                    color.w = 1 - life
                    let sway = sinf(life * 6 + seed.start * 20) * 12
                    items[i] = MetalItem(place: SIMD2<Float>(seed.x * wide + sway, life * life * tall), size: seed.size,
                                         round: seed.size / 2, color: color)
                }
            }
        }
    }

    static func zoom(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("UIImageView with the picture prepared for display, transform set on every frame")
        c.note(caveat)
        let picture = try await Loader.picture(c.collector.url("/img/big.jpg"))
        let ready = await picture.byPreparingForDisplay() ?? picture
        let holder = UIView(frame: c.stage.bounds)
        holder.clipsToBounds = true
        let view = UIImageView(image: ready)
        view.contentMode = .scaleAspectFill
        view.frame = holder.bounds
        holder.addSubview(view)
        c.stage.addSubview(holder)
        await c.settle(0.5)
        await c.motion(4, halts: [c.hold(2, "middle")]) { t, _ in
            let part = 0.5 - 0.5 * cos(t / 4 * 2 * Double.pi)
            let scale = 1 + 5 * part
            let far = Double(holder.bounds.width) * 1.5 * part
            view.transform = CGAffineTransform(translationX: CGFloat(sin(t * 2) * far), y: CGFloat(cos(t * 1.5) * far * 0.6))
                .scaledBy(x: CGFloat(scale), y: CGFloat(scale))
        }
    }
}
