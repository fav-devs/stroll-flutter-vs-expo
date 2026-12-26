import UIKit

/// The first scroll view inside a view. SwiftUI's lists and scroll views stand on one.
@MainActor
func findScrollView(in view: UIView) -> UIScrollView? {
    if let scroll = view as? UIScrollView, scroll.contentSize.height > scroll.bounds.height { return scroll }
    for child in view.subviews {
        if let found = findScrollView(in: child) { return found }
    }
    return nil
}

extension Ctx {
    /// Scrolls by code at an even speed and keeps the frames.
    func scroll(_ view: UIScrollView, by distance: CGFloat, seconds: Double, key: String? = "all",
                halts: [FrameClock.Halt] = [], each: ((Double) -> Void)? = nil) async {
        let start = view.contentOffset.y
        await motion(seconds, key: key, halts: halts) { t, _ in
            view.contentOffset.y = start + distance * CGFloat(t / seconds)
            each?(t)
        }
    }
}

/// Small pictures made by the app itself, for tests that aren't about loading.
@MainActor
enum Pictures {
    static let tiles: [UIImage] = (0..<24).map { Pictures.tile($0, side: 96) }

    static func tile(_ index: Int, side: CGFloat) -> UIImage {
        let format = UIGraphicsImageRendererFormat()
        format.opaque = true
        format.scale = UIScreen.main.scale
        return UIGraphicsImageRenderer(size: CGSize(width: side, height: side), format: format).image { context in
            let a = Look.palette[index % Look.palette.count]
            let b = Look.palette[(index * 3 + 5) % Look.palette.count]
            a.setFill()
            context.fill(CGRect(x: 0, y: 0, width: side, height: side))
            b.setFill()
            let turn = CGFloat(index) * 0.7
            let place = CGPoint(x: side / 2 + cos(turn) * side * 0.22, y: side / 2 + sin(turn) * side * 0.22)
            context.cgContext.fillEllipse(in: CGRect(x: place.x - side * 0.3, y: place.y - side * 0.3, width: side * 0.6, height: side * 0.6))
            UIColor.white.withAlphaComponent(0.85).setFill()
            context.fill(CGRect(x: side * 0.1, y: side * 0.78, width: side * 0.5, height: side * 0.08))
        }
    }
}
