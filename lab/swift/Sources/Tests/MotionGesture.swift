import UIKit

/// A card that sits under the finger. Every touch keeps its own time, so that the lag to the next frame can be told.
@MainActor
private final class DragCard: UIView {
    var touched: ((TimeInterval) -> Void)?
    var dropped: ((CGPoint) -> Void)?
    private var grip = CGPoint.zero
    private var last: (place: CGPoint, time: TimeInterval)?
    private var speed = CGPoint.zero

    override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = touches.first, let above = superview else { return }
        if let shown = layer.presentation() { center = shown.position }
        layer.removeAllAnimations()
        let place = touch.location(in: above)
        grip = CGPoint(x: center.x - place.x, y: center.y - place.y)
        last = (place, touch.timestamp)
        speed = .zero
    }

    override func touchesMoved(_ touches: Set<UITouch>, with event: UIEvent?) {
        guard let touch = touches.first, let above = superview else { return }
        let place = touch.location(in: above)
        center = CGPoint(x: place.x + grip.x, y: place.y + grip.y)
        if let before = last, touch.timestamp > before.time {
            let dt = CGFloat(touch.timestamp - before.time)
            speed = CGPoint(x: (place.x - before.place.x) / dt, y: (place.y - before.place.y) / dt)
        }
        last = (place, touch.timestamp)
        touched?(touch.timestamp)
    }

    override func touchesEnded(_ touches: Set<UITouch>, with event: UIEvent?) { dropped?(speed) }
    override func touchesCancelled(_ touches: Set<UITouch>, with event: UIEvent?) { dropped?(.zero) }
}

@MainActor
enum MotionGesture {
    static func drag(_ c: Ctx) async throws {
        c.note("UIView moved in touchesMoved; the lag runs from the touch's own time to the time its frame is due on screen")
        let card = DragCard(frame: CGRect(x: 0, y: 0, width: 180, height: 120))
        card.backgroundColor = Look.accent
        card.layer.cornerRadius = 28
        let home = CGPoint(x: c.size.width / 2, y: c.size.height / 2 - 60)
        card.center = home
        c.stage.addSubview(card)
        let hint = UILabel(frame: CGRect(x: 0, y: 24, width: c.size.width, height: 24))
        hint.text = "Drag the card and throw it"
        hint.textAlignment = .center
        hint.font = .preferredFont(forTextStyle: .body)
        c.stage.addSubview(hint)

        var waiting: TimeInterval?
        card.touched = { waiting = $0 }
        let bounds = c.stage.bounds
        card.dropped = { speed in
            // Where an ordinary scroll view would stop, kept on the page.
            let far = CGPoint(x: min(max(card.center.x + speed.x * 0.2, 90), bounds.width - 90),
                              y: min(max(card.center.y + speed.y * 0.2, 60), bounds.height - 120))
            let way = max(1, hypot(far.x - card.center.x, far.y - card.center.y))
            UIView.animate(springDuration: 0.6, bounce: 0.25, initialSpringVelocity: min(12, hypot(speed.x, speed.y) / way),
                           options: [.allowUserInteraction]) { card.center = far }
        }
        let clock = FrameClock()
        clock.onLink = { link in
            guard let time = waiting else { return }
            waiting = nil
            c.sample("lag_ms", (link.targetTimestamp - time) * 1000)
        }
        let times = await clock.run(seconds: 3600, stop: { c.dead }) { _, _ in }
        if c.samples["lag_ms"] != nil {
            c.frames["all"] = Array(times.suffix(20_000))
            c.status = "pass"
        }
    }
}
