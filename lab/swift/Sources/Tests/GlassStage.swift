import SwiftUI
import UIKit

/// The stage every glass test uses: 360 × 420, stripes 24 wide, a white line every 60.
@MainActor
enum GlassStage {
    static let size = CGSize(width: 360, height: 420)
    static let glass = CGRect(x: 60, y: 150, width: 240, height: 120)
    static let radius: CGFloat = 32
    static let period: CGFloat = 144
    static let colors: [UIColor] = [
        Look.hex(0xFF5A2A), Look.hex(0x1B8CF8), Look.hex(0xC2EF45),
        Look.hex(0x111114), Look.hex(0xFFFFFF), Look.hex(0xA3123A),
    ]

    static func stripes(width: CGFloat, height: CGFloat) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.opaque = true
        format.scale = UIScreen.main.scale
        let renderer = UIGraphicsImageRenderer(size: CGSize(width: width, height: height), format: format)
        return renderer.image { context in
            var x: CGFloat = 0
            var index = 0
            while x < width {
                colors[index % colors.count].setFill()
                context.fill(CGRect(x: x, y: 0, width: 24, height: height))
                x += 24
                index += 1
            }
            UIColor.white.setFill()
            var y: CGFloat = 30
            while y < height {
                context.fill(CGRect(x: 0, y: y, width: width, height: 3))
                y += 60
            }
        }
    }

    /// One period wider than the stage, so that it can scroll without an end.
    static let wide: UIImage = stripes(width: size.width + period, height: size.height)

    /// The stage's place inside the page, on whole points.
    static func frame(in c: Ctx) -> CGRect {
        CGRect(x: ((c.size.width - size.width) / 2).rounded(.down), y: ((c.size.height - size.height) / 2).rounded(.down),
               width: size.width, height: size.height)
    }

    static func rect(_ c: Ctx) -> CGRect { c.stage.convert(frame(in: c), to: nil) }

    static func caption(_ c: Ctx, _ text: String) {
        let label = UILabel()
        label.text = text
        label.font = .preferredFont(forTextStyle: .footnote)
        label.textColor = .secondaryLabel
        label.textAlignment = .center
        let place = frame(in: c)
        label.frame = CGRect(x: 0, y: place.maxY + 16, width: c.size.width, height: 20)
        c.stage.addSubview(label)
    }
}

/// The stripes, clipped to the stage, which can slide sideways.
@MainActor
final class StripesView: UIView {
    private let picture = UIImageView(image: GlassStage.wide)

    override init(frame: CGRect) {
        super.init(frame: frame)
        clipsToBounds = true
        picture.frame = CGRect(origin: .zero, size: GlassStage.wide.size)
        addSubview(picture)
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    var shift: CGFloat = 0 {
        didSet {
            let left = shift.truncatingRemainder(dividingBy: GlassStage.period)
            picture.transform = CGAffineTransform(translationX: -left, y: 0)
        }
    }
}

struct StripesPicture: View {
    var shift: CGFloat = 0

    var body: some View {
        Image(uiImage: GlassStage.wide)
            .offset(x: -shift.truncatingRemainder(dividingBy: GlassStage.period))
            .frame(width: GlassStage.size.width, height: GlassStage.size.height, alignment: .topLeading)
            .clipped()
    }
}

enum GlassKind { case none, regular, clear, tinted }

enum Curve {
    static func ease(_ t: Double) -> Double {
        let x = min(1, max(0, t))
        return x * x * (3 - 2 * x)
    }

    /// Goes through (time, value) points, easing from one to the next.
    static func along(_ t: Double, _ points: [(Double, Double)]) -> Double {
        guard let first = points.first, let last = points.last else { return 0 }
        if t <= first.0 { return first.1 }
        for index in 1..<points.count where t <= points[index].0 {
            let a = points[index - 1]
            let b = points[index]
            let part = ease((t - a.0) / max(0.0001, b.0 - a.0))
            return a.1 + (b.1 - a.1) * part
        }
        return last.1
    }
}
