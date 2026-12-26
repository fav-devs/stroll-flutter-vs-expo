import ImageIO
import SwiftUI
import UIKit
import WebKit

/// Loads files the way an app does: URLSession, and an NSCache for pictures already made.
@MainActor
enum Loader {
    private static let session: URLSession = {
        let config = URLSessionConfiguration.default
        config.urlCache = URLCache(memoryCapacity: 32 << 20, diskCapacity: 128 << 20)
        config.httpMaximumConnectionsPerHost = 8
        config.timeoutIntervalForRequest = 15
        return URLSession(configuration: config)
    }()
    static let cache = NSCache<NSURL, UIImage>()

    static func data(_ url: URL) async throws -> Data {
        let (data, response) = try await session.data(from: url)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code != 200 { throw Stop.fail("\(url.lastPathComponent): status \(code)") }
        return data
    }

    static func picture(_ url: URL) async throws -> UIImage {
        let data = try await Loader.data(url)
        guard let picture = UIImage(data: data, scale: UIScreen.main.scale) else { throw Stop.fail("\(url.lastPathComponent) could not be read") }
        return picture
    }

    /// Decoded for the screen and remembered.
    static func cached(_ url: URL) async throws -> UIImage {
        if let known = cache.object(forKey: url as NSURL) { return known }
        let picture = try await Loader.picture(url)
        let ready = await picture.byPreparingForDisplay() ?? picture
        cache.setObject(ready, forKey: url as NSURL)
        return ready
    }
}

@MainActor
enum ImageTests {
    private static func framed(_ c: Ctx, _ image: UIImage?, _ frame: CGRect, fill: Bool = true) -> UIImageView {
        let view = UIImageView(image: image)
        view.frame = frame
        view.contentMode = fill ? .scaleAspectFill : .scaleAspectFit
        view.clipsToBounds = true
        c.stage.addSubview(view)
        return view
    }

    private static func label(_ c: Ctx, _ text: String, _ frame: CGRect) {
        let label = UILabel(frame: frame)
        label.text = text
        label.font = .preferredFont(forTextStyle: .footnote)
        label.textColor = .secondaryLabel
        label.numberOfLines = 0
        c.stage.addSubview(label)
    }

    static func decode(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession, UIImage and byPreparingForDisplay; ends with the first screen refresh after the picture was set. Loading over the network is part of the time")
        let view = framed(c, nil, c.stage.bounds, fill: false)
        let stamp = Int(Date().timeIntervalSince1970)
        for round in 0..<5 {
            if c.dead { return }
            view.image = nil
            await c.settle(0.2)
            let start = clockNow()
            let picture = try await Loader.picture(c.collector.url("/img/big.jpg?n=\(stamp)-\(round)"))
            view.image = await picture.byPreparingForDisplay() ?? picture
            await nextFrame()
            c.sample("show_ms", milliseconds(since: start))
        }
        await c.settle()
        await c.shot("show")
    }

    /// Ten by ten, so that all hundred are on screen. Returns the time until the last one was drawn.
    private static func showGrid(_ c: Ctx) async throws -> Double {
        let side = min(c.size.width, c.size.height) / 10
        let start = clockNow()
        var views: [UIImageView] = []
        for i in 0..<100 {
            views.append(framed(c, nil, CGRect(x: CGFloat(i % 10) * side, y: 12 + CGFloat(i / 10) * side, width: side - 2, height: side - 2)))
        }
        try await withThrowingTaskGroup(of: Void.self) { group in
            for (i, view) in views.enumerated() {
                let url = c.collector.url("/img/thumb/\(i).jpg")
                group.addTask { @MainActor in view.image = try await Loader.cached(url) }
            }
            try await group.waitForAll()
        }
        await nextFrame()
        return milliseconds(since: start)
    }

    static func grid(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession with eight connections, byPreparingForDisplay, NSCache; the pictures were not in memory")
        Loader.cache.removeAllObjects()
        c.metric("all_ms", try await showGrid(c))
        await c.settle()
        await c.shot("show")
    }

    static func cache(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("decoded pictures from an NSCache")
        _ = try await showGrid(c)
        c.clear()
        await c.settle()
        c.metric("all_ms", try await showGrid(c))
    }

    static func shrink(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("left the plain UIImageView, right the same picture made smaller first by byPreparingThumbnail")
        let data = try await Loader.data(c.collector.url("/img/rings.png"))
        guard let picture = UIImage(data: data) else { throw Stop.fail("rings.png could not be read") }
        let pixels = 180 * UIScreen.main.scale
        let left = (c.size.width - 360) / 3
        _ = framed(c, picture, CGRect(x: left, y: 40, width: 180, height: 180))
        let small = await picture.byPreparingThumbnail(ofSize: CGSize(width: pixels, height: pixels))
        _ = framed(c, small, CGRect(x: left * 2 + 180, y: 40, width: 180, height: 180))
        label(c, "UIImageView alone", CGRect(x: left, y: 226, width: 180, height: 20))
        label(c, "Prepared thumbnail", CGRect(x: left * 2 + 180, y: 226, width: 180, height: 20))
        await c.settle(0.5)
        await c.shot("show", rect: c.stage.convert(CGRect(x: 0, y: 30, width: c.size.width, height: 220), to: nil))
    }

    static func bands(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("above ramp.png, below a CAGradientLayer")
        let picture = try await Loader.picture(c.collector.url("/img/ramp.png"))
        let wide = c.size.width - 32
        let tall = min(250, (c.size.height - 160) / 2)
        let first = framed(c, picture, CGRect(x: 16, y: 40, width: wide, height: tall))
        first.contentMode = .scaleToFill
        let layer = CAGradientLayer()
        layer.frame = CGRect(x: 16, y: 80 + tall, width: wide, height: tall)
        layer.colors = [Look.hex(0x0B1026).cgColor, Look.hex(0x5B3DF5).cgColor]
        layer.startPoint = CGPoint(x: 0, y: 0.5)
        layer.endPoint = CGPoint(x: 1, y: 0.5)
        c.stage.layer.addSublayer(layer)
        label(c, "ramp.png", CGRect(x: 16, y: 16, width: 200, height: 20))
        label(c, "CAGradientLayer", CGRect(x: 16, y: 56 + tall, width: 200, height: 20))
        await c.settle(0.5)
        await c.shot("show")
        await c.linger()
    }

    static func color(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("above p3.png, below Display P3 red beside sRGB red. The screen's gamut is \(c.page.traitCollection.displayGamut == .P3 ? "P3" : "sRGB")")
        let picture = try await Loader.picture(c.collector.url("/img/p3.png"))
        let wide = c.size.width - 32
        _ = framed(c, picture, CGRect(x: 16, y: 40, width: wide, height: wide / 2), fill: false)
        let reds: [(UIColor, String)] = [
            (UIColor(displayP3Red: 1, green: 0, blue: 0, alpha: 1), "Display P3 red"),
            (UIColor(red: 1, green: 0, blue: 0, alpha: 1), "sRGB red"),
        ]
        for (i, red) in reds.enumerated() {
            let box = UIView(frame: CGRect(x: 16 + CGFloat(i) * wide / 2, y: 80 + wide / 2, width: wide / 2, height: 160))
            box.backgroundColor = red.0
            c.stage.addSubview(box)
            label(c, red.1, CGRect(x: 16 + CGFloat(i) * wide / 2, y: 246 + wide / 2, width: wide / 2, height: 20))
        }
        await c.settle(0.5)
        await c.shot("show")
    }

    static func text(_ c: Ctx) async throws {
        c.note("SwiftUI Text")
        c.show(ParagraphsView())
        await c.settle(0.5)
        await c.shot("show")
    }

    static func fade(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("a 16-pixel version made big and blurred by Core Image, then the picture's alpha on every frame")
        let picture = try await Loader.picture(c.collector.url("/img/sample.jpg"))
        let frame = CGRect(x: 16, y: 40, width: c.size.width - 32, height: (c.size.width - 32) * 2 / 3)
        let tiny = await picture.byPreparingThumbnail(ofSize: CGSize(width: 24, height: 16))
        _ = framed(c, tiny.flatMap { blurred($0) } ?? tiny, frame)
        await c.settle(0.6)
        let view = framed(c, picture, frame)
        view.alpha = 0
        await c.motion(0.6, key: nil, halts: [c.hold(0.3, "middle")]) { t, _ in view.alpha = CGFloat(Curve.ease(t / 0.6)) }
        view.alpha = 1
    }

    private static func blurred(_ image: UIImage) -> UIImage? {
        guard let input = CIImage(image: image) else { return nil }
        let soft = input.clampedToExtent().applyingGaussianBlur(sigma: 1.2).cropped(to: input.extent)
        guard let made = CIContext().createCGImage(soft, from: input.extent) else { return nil }
        return UIImage(cgImage: made)
    }

    // MARK: Formats

    static func formats(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("UIImage for the first five, CGAnimateImageDataWithBlock for the GIF, WKWebView for the SVG, which UIImage can't read from a file")
        var ok = 0
        var wrong: [String] = []
        let wide = (c.size.width - 48) / 2
        let tall = wide * 2 / 3
        func place(_ i: Int) -> CGRect {
            CGRect(x: 16 + CGFloat(i % 2) * (wide + 16), y: 12 + CGFloat(i / 2) * (tall + 12), width: wide, height: tall)
        }
        for (i, kind) in ["jpg", "png", "webp", "avif", "heic"].enumerated() {
            let data = try? await Loader.data(c.collector.url("/img/sample.\(kind)"))
            var drawn: UIImage?
            if let data, let image = UIImage(data: data) { drawn = await image.byPreparingForDisplay() }
            _ = framed(c, drawn, place(i))
            if drawn == nil { wrong.append(kind) } else { ok += 1 }
        }
        let moving = framed(c, nil, place(5))
        var seen = 0
        var over = false
        if let data = try? await Loader.data(c.collector.url("/img/sample.gif")) {
            let status = CGAnimateImageDataWithBlock(data as CFData, nil) { _, image, stop in
                moving.image = UIImage(cgImage: image)
                seen += 1
                if over { stop.pointee = true }
            }
            if status == noErr { _ = await c.until(3) { seen >= 2 } }
        }
        if seen >= 2 { ok += 1 } else { wrong.append(seen == 1 ? "gif (does not move)" : "gif") }
        if let data = try? await Loader.data(c.collector.url("/img/sample.svg")), await svg(c, data, place(6)) { ok += 1 } else { wrong.append("svg") }
        c.metric("ok", Double(ok))
        if !wrong.isEmpty { c.reason = "not drawn: " + wrong.joined(separator: ", ") }
        await c.settle()
        await c.shot("show")
        over = true
    }

    private static func svg(_ c: Ctx, _ data: Data, _ frame: CGRect) async -> Bool {
        let web = WKWebView(frame: frame)
        web.isOpaque = false
        web.scrollView.isScrollEnabled = false
        c.stage.addSubview(web)
        let source = data.base64EncodedString()
        web.loadHTMLString("<meta name='viewport' content='width=device-width'><style>body{margin:0}img{width:100vw;height:100vh;object-fit:contain}</style><img id='p' src='data:image/svg+xml;base64,\(source)'>", baseURL: nil)
        for _ in 0..<60 {
            await pause(0.1)
            if c.dead { return false }
            let width = try? await web.evaluateJavaScript("(function(){var p=document.getElementById('p');return p&&p.complete?p.naturalWidth:0})()")
            if let width = width as? NSNumber, width.intValue > 0 { return true }
        }
        return false
    }
}

private struct ParagraphsView: View {
    private let sizes: [CGFloat] = [9, 12, 17, 34]
    private let words = "Office waffles, difficult fjords 👩🏽‍🚀. مرحبا بالعالم. नमस्ते दुनिया। สวัสดีชาวโลก."

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            ForEach(sizes, id: \.self) { size in
                Text(words).font(.system(size: size))
            }
            Spacer()
        }
        .padding(16)
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
