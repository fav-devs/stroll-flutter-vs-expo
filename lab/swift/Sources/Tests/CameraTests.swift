import AVFoundation
import UIKit

@MainActor
enum CameraTests {
    /// A running camera with its preview over the whole stage, and the time it took to its first picture.
    private static func open(_ c: Ctx, scan: Bool = false) async throws -> (rig: CameraRig, ready: Double) {
        let device = try await CameraRig.allowed()
        let start = clockNow()
        let rig = CameraRig()
        let preview = PreviewView(frame: c.stage.bounds)
        preview.show(rig.session)
        c.stage.addSubview(preview)
        try await rig.start(device, scan: scan)
        if !(await c.until(10) { rig.frameCount > 0 }) {
            rig.stop()
            throw Stop.fail("the camera gave no picture within 10 s")
        }
        await nextFrame()
        return (rig, milliseconds(since: start))
    }

    static func start(_ c: Ctx) async throws {
        c.note("AVCaptureSession with a preview layer; ready means the first frame reached the app and the screen was refreshed once more")
        let (rig, ready) = try await open(c)
        c.metric("ready_ms", ready)
        await c.settle(0.8)
        await c.shot("show")
        rig.stop()
    }

    static func over(_ c: Ctx) async throws {
        let (rig, _) = try await open(c)
        let panel: UIView
        let frame = CGRect(x: c.size.width / 2 - 120, y: c.size.height / 2, width: 240, height: 120)
        if #available(iOS 26, *) {
            c.note("a UIGlassEffect panel and a second, round preview layer")
            panel = Glass26.view(.regular, frame: frame, radius: 32)
        } else {
            c.note("a UIBlurEffect panel and a second, round preview layer")
            let blur = UIVisualEffectView(effect: UIBlurEffect(style: .systemThinMaterial))
            blur.frame = frame
            blur.layer.cornerRadius = 32
            blur.clipsToBounds = true
            panel = blur
        }
        let round = PreviewView(frame: CGRect(x: c.size.width / 2 - 70, y: 60, width: 140, height: 140))
        round.show(rig.session)
        round.layer.cornerRadius = 70
        round.clipsToBounds = true
        round.layer.borderColor = UIColor.white.cgColor
        round.layer.borderWidth = 3
        c.stage.addSubview(round)
        c.stage.addSubview(panel)
        await c.settle(0.5)
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            panel.transform = CGAffineTransform(translationX: CGFloat(sin(t * 3) * 70), y: CGFloat(cos(t * 2) * 50))
        }
        rig.stop()
    }

    static func effect(_ c: Ctx) async throws {
        c.note("camera frames as Metal textures through a pixel and color shader")
        let (rig, _) = try await open(c)
        // The sensor's picture lies on its side: draw it that way and turn the view.
        let size = c.size
        let metal = try MetalStage.make(frame: CGRect(x: 0, y: 0, width: size.height, height: size.width), program: .camera)
        metal.center = CGPoint(x: size.width / 2, y: size.height / 2)
        metal.transform = CGAffineTransform(rotationAngle: CGFloat.pi / 2)
        c.stage.addSubview(metal)
        let maker = TextureMaker()
        let before = rig.frameCount
        var drawn = 0
        await c.motion(3, halts: [c.hold(1.5, "middle")]) { t, _ in
            guard let buffer = rig.newest() else { return }
            let textures = maker.textures(buffer)
            if textures.count == 2 {
                metal.drawFull(time: t, textures: textures)
                drawn += 1
            }
        }
        c.note("\(rig.frameCount - before) camera frames came in, also while a picture was taken")
        rig.stop()
        if drawn == 0 { throw Stop.fail("no camera frame could be made into a texture") }
    }

    static func photo(_ c: Ctx) async throws {
        c.note("AVCapturePhotoOutput at the biggest size the format offers, written with Data.write")
        let (rig, _) = try await open(c)
        defer { rig.stop() }
        await c.settle(1)
        for round in 0..<3 {
            let start = clockNow()
            let photo = try await rig.photo()
            let file = FileManager.default.temporaryDirectory.appendingPathComponent("photo-\(round).heic")
            try photo.data.write(to: file)
            c.sample("photo_ms", milliseconds(since: start))
            c.metric("megapixels", Double(photo.width * photo.height) / 1_000_000)
            c.note("photo \(round + 1): \(photo.width) × \(photo.height), \(photo.data.count / 1024) KB")
            try? FileManager.default.removeItem(at: file)
        }
    }

    static func scan(_ c: Ctx) async throws {
        c.note("AVCaptureMetadataOutput")
        let (rig, _) = try await open(c, scan: true)
        let label = UILabel(frame: CGRect(x: 16, y: c.size.height - 140, width: c.size.width - 32, height: 80))
        label.text = "Hold a QR code in front of the camera"
        label.numberOfLines = 0
        label.textAlignment = .center
        label.font = .preferredFont(forTextStyle: .headline)
        label.backgroundColor = .systemBackground
        label.layer.cornerRadius = 16
        label.clipsToBounds = true
        c.stage.addSubview(label)
        rig.onCode = { text in
            label.text = text
            c.status = "pass"
        }
        await c.page.untilClosed()
        rig.stop()
    }
}
