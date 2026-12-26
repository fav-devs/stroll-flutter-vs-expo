import AVFoundation
import CoreVideo
import Metal
import UIKit

/// One camera session. Its slow calls and its frames live on their own queue.
final class CameraRig: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate, AVCaptureMetadataOutputObjectsDelegate, @unchecked Sendable {
    let session = AVCaptureSession()
    let photos = AVCapturePhotoOutput()
    private let video = AVCaptureVideoDataOutput()
    private let codes = AVCaptureMetadataOutput()
    private let queue = DispatchQueue(label: "lab.camera")
    private let lock = NSLock()
    private var latest: CVPixelBuffer?
    private var counted = 0

    /// Called on the main thread.
    var onCode: ((String) -> Void)?

    static func allowed() async throws -> AVCaptureDevice {
        guard let device = AVCaptureDevice.default(.builtInWideAngleCamera, for: .video, position: .back) ?? AVCaptureDevice.default(for: .video) else {
            throw Stop.skip("no camera on this device")
        }
        switch AVCaptureDevice.authorizationStatus(for: .video) {
        case .authorized: return device
        case .notDetermined:
            if await AVCaptureDevice.requestAccess(for: .video) { return device }
            throw Stop.skip("the camera was not allowed")
        default: throw Stop.skip("the camera was not allowed")
        }
    }

    func start(_ device: AVCaptureDevice, scan: Bool = false) async throws {
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            queue.async {
                do {
                    try self.build(device, scan: scan)
                    self.session.startRunning()
                    c.resume()
                } catch {
                    c.resume(throwing: error)
                }
            }
        }
    }

    private func build(_ device: AVCaptureDevice, scan: Bool) throws {
        try connect(device, scan: scan)
        // Only now, with the format settled, is it known how big a photo can be.
        if let most = device.activeFormat.supportedMaxPhotoDimensions.last { photos.maxPhotoDimensions = most }
    }

    private func connect(_ device: AVCaptureDevice, scan: Bool) throws {
        session.beginConfiguration()
        defer { session.commitConfiguration() }
        session.sessionPreset = .photo
        let input = try AVCaptureDeviceInput(device: device)
        guard session.canAddInput(input) else { throw Stop.fail("the camera can't be used as an input") }
        session.addInput(input)
        video.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_420YpCbCr8BiPlanarFullRange)]
        video.alwaysDiscardsLateVideoFrames = true
        video.setSampleBufferDelegate(self, queue: queue)
        if session.canAddOutput(video) { session.addOutput(video) }
        if session.canAddOutput(photos) { session.addOutput(photos) }
        if scan, session.canAddOutput(codes) {
            session.addOutput(codes)
            codes.setMetadataObjectsDelegate(self, queue: queue)
            if codes.availableMetadataObjectTypes.contains(.qr) { codes.metadataObjectTypes = [.qr] }
        }
    }

    func stop() {
        queue.async { self.session.stopRunning() }
    }

    var frameCount: Int {
        lock.lock()
        defer { lock.unlock() }
        return counted
    }

    func newest() -> CVPixelBuffer? {
        lock.lock()
        defer { lock.unlock() }
        return latest
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        guard let buffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }
        lock.lock()
        latest = buffer
        counted += 1
        lock.unlock()
    }

    func metadataOutput(_ output: AVCaptureMetadataOutput, didOutput metadataObjects: [AVMetadataObject], from connection: AVCaptureConnection) {
        guard let code = metadataObjects.first as? AVMetadataMachineReadableCodeObject, let text = code.stringValue else { return }
        DispatchQueue.main.async { self.onCode?(text) }
    }

    /// Takes one photo and gives back the file's data and its pixels.
    func photo() async throws -> (data: Data, width: Int, height: Int) {
        let settings = AVCapturePhotoSettings()
        settings.maxPhotoDimensions = photos.maxPhotoDimensions
        let taker = PhotoTaker()
        return try await withCheckedThrowingContinuation { (c: CheckedContinuation<(data: Data, width: Int, height: Int), Error>) in
            taker.done = c
            taker.keep = taker
            photos.capturePhoto(with: settings, delegate: taker)
        }
    }
}

private final class PhotoTaker: NSObject, AVCapturePhotoCaptureDelegate, @unchecked Sendable {
    var done: CheckedContinuation<(data: Data, width: Int, height: Int), Error>?
    var keep: PhotoTaker?

    func photoOutput(_ output: AVCapturePhotoOutput, didFinishProcessingPhoto photo: AVCapturePhoto, error: Error?) {
        let c = done
        done = nil
        keep = nil
        if let error {
            c?.resume(throwing: error)
        } else if let data = photo.fileDataRepresentation() {
            let size = photo.resolvedSettings.photoDimensions
            c?.resume(returning: (data: data, width: Int(size.width), height: Int(size.height)))
        } else {
            c?.resume(throwing: Stop.fail("the photo had no file data"))
        }
    }
}

final class PreviewView: UIView {
    override class var layerClass: AnyClass { AVCaptureVideoPreviewLayer.self }

    func show(_ session: AVCaptureSession) {
        guard let preview = layer as? AVCaptureVideoPreviewLayer else { return }
        preview.session = session
        preview.videoGravity = .resizeAspectFill
    }
}

/// Turns camera buffers into Metal textures without a copy.
final class TextureMaker {
    private var cache: CVMetalTextureCache?
    /// The textures live only as long as these.
    private var held: [CVMetalTexture] = []

    init() {
        if let device = MTLCreateSystemDefaultDevice() {
            CVMetalTextureCacheCreate(kCFAllocatorDefault, nil, device, nil, &cache)
        }
    }

    func textures(_ buffer: CVPixelBuffer) -> [MTLTexture] {
        guard let cache else { return [] }
        var result: [MTLTexture] = []
        var holding: [CVMetalTexture] = []
        for plane in 0..<2 {
            var made: CVMetalTexture?
            CVMetalTextureCacheCreateTextureFromImage(kCFAllocatorDefault, cache, buffer, nil, plane == 0 ? .r8Unorm : .rg8Unorm,
                                                      CVPixelBufferGetWidthOfPlane(buffer, plane), CVPixelBufferGetHeightOfPlane(buffer, plane), plane, &made)
            guard let made, let texture = CVMetalTextureGetTexture(made) else { return [] }
            holding.append(made)
            result.append(texture)
        }
        held = holding + held.prefix(4)
        return result
    }
}
