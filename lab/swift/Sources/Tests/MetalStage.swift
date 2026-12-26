import Metal
import QuartzCore
import UIKit

/// Metal, compiled when the app runs, so that the build needs no Metal toolchain.
enum MetalSource {
    static let text = """
    #include <metal_stdlib>
    using namespace metal;

    struct Item { float2 place; float size; float round; float4 color; };
    struct Scene { float2 size; float time; float pad; };
    struct Dot { float4 position [[position]]; float2 at; float size [[flat]]; float round [[flat]]; float4 color [[flat]]; };

    constant float2 corners[4] = { float2(-1, -1), float2(1, -1), float2(-1, 1), float2(1, 1) };

    vertex Dot itemVertex(uint v [[vertex_id]], uint i [[instance_id]],
                          const device Item *items [[buffer(0)]], constant Scene &scene [[buffer(1)]]) {
        Item item = items[i];
        float2 at = corners[v] * (item.size * 0.5 + 1.0);
        float2 p = (item.place + at) / scene.size * 2.0 - 1.0;
        Dot out;
        out.position = float4(p.x, -p.y, 0, 1);
        out.at = at;
        out.size = item.size;
        out.round = item.round;
        out.color = item.color;
        return out;
    }

    fragment float4 itemFragment(Dot in [[stage_in]]) {
        float2 q = abs(in.at) - in.size * 0.5 + in.round;
        float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - in.round;
        float a = in.color.a * clamp(0.5 - d / max(fwidth(d), 0.0001), 0.0, 1.0);
        return float4(in.color.rgb * a, a);
    }

    struct Full { float4 position [[position]]; float2 uv; };

    vertex Full fullVertex(uint v [[vertex_id]]) {
        Full out;
        out.position = float4(corners[v], 0, 1);
        out.uv = corners[v] * float2(0.5, -0.5) + 0.5;
        return out;
    }

    fragment float4 plasmaFragment(Full in [[stage_in]], constant Scene &scene [[buffer(1)]]) {
        float2 p = in.uv * scene.size / 60.0;
        float t = scene.time * 2.0;
        float v = sin(p.x + t) + sin(p.y * 1.3 - t * 0.7) + sin((p.x + p.y) * 0.8 + t * 1.3);
        float2 c = p - scene.size / 120.0 + 2.0 * float2(sin(t * 0.5), cos(t * 0.4));
        v += sin(length(c) * 1.6 - t);
        float3 color = 0.5 + 0.5 * cos(v * 1.2 + float3(0.0, 2.1, 4.2));
        return float4(color, 1);
    }

    fragment float4 blobFragment(Full in [[stage_in]], constant Scene &scene [[buffer(1)]]) {
        float2 p = in.uv * scene.size;
        float field = 0.0;
        for (int i = 0; i < 5; i++) {
            float a = scene.time * (0.9 + 0.22 * float(i)) + float(i) * 1.2566;
            float2 c = scene.size * 0.5 + float2(cos(a) * 95.0, sin(a * 1.3) * 120.0);
            float r = 44.0 + 6.0 * float(i % 3);
            field += r * r / max(dot(p - c, p - c), 1.0);
        }
        float edge = max(fwidth(field), 0.0001);
        float a = clamp((field - 1.0) / edge + 0.5, 0.0, 1.0);
        float3 color = mix(float3(0.357, 0.239, 0.961), float3(1.0, 0.353, 0.165), clamp((field - 1.0) * 0.35, 0.0, 1.0));
        return float4(color * a, a);
    }

    fragment float4 cameraFragment(Full in [[stage_in]], constant Scene &scene [[buffer(1)]],
                                   texture2d<float> luma [[texture(0)]], texture2d<float> chroma [[texture(1)]]) {
        constexpr sampler s(filter::linear, address::clamp_to_edge);
        float2 cells = scene.size / 10.0;
        float2 uv = (floor(in.uv * cells) + 0.5) / cells;
        float y = luma.sample(s, uv).r;
        float2 c = chroma.sample(s, uv).rg - 0.5;
        float3 rgb = float3(y + 1.5748 * c.y, y - 0.1873 * c.x - 0.4681 * c.y, y + 1.8556 * c.x);
        float wave = 0.5 + 0.5 * sin(scene.time * 2.0);
        rgb = mix(rgb, 1.0 - rgb.gbr, wave * 0.7);
        return float4(clamp(rgb, 0.0, 1.0), 1);
    }
    """
}

struct MetalItem {
    var place: SIMD2<Float>
    var size: Float
    var round: Float
    var color: SIMD4<Float>
}

struct MetalScene {
    var size: SIMD2<Float>
    var time: Float
    var pad: Float = 0
}

/// A CAMetalLayer that draws when told to, with instanced squares or one full-screen shader.
@MainActor
final class MetalStage: UIView {
    enum Program: String { case items, plasma, blob, camera }

    override class var layerClass: AnyClass { CAMetalLayer.self }

    private let queue: MTLCommandQueue
    private let pipeline: MTLRenderPipelineState
    private var buffers: [MTLBuffer] = []
    private var turn = 0
    private let room: Int
    private let free = DispatchSemaphore(value: 3)

    static func make(frame: CGRect, program: Program, room: Int = 1) throws -> MetalStage {
        guard let device = MTLCreateSystemDefaultDevice(), let queue = device.makeCommandQueue() else {
            throw Stop.unsupported("this device has no Metal")
        }
        let library = try device.makeLibrary(source: MetalSource.text, options: nil)
        let plan = MTLRenderPipelineDescriptor()
        plan.vertexFunction = library.makeFunction(name: program == .items ? "itemVertex" : "fullVertex")
        plan.fragmentFunction = library.makeFunction(name: program == .items ? "itemFragment" : program.rawValue + "Fragment")
        let color: MTLRenderPipelineColorAttachmentDescriptor = plan.colorAttachments[0]
        color.pixelFormat = .bgra8Unorm
        color.isBlendingEnabled = true
        color.sourceRGBBlendFactor = .one
        color.sourceAlphaBlendFactor = .one
        color.destinationRGBBlendFactor = .oneMinusSourceAlpha
        color.destinationAlphaBlendFactor = .oneMinusSourceAlpha
        let pipeline = try device.makeRenderPipelineState(descriptor: plan)
        return MetalStage(frame: frame, device: device, queue: queue, pipeline: pipeline, room: room)
    }

    private init(frame: CGRect, device: MTLDevice, queue: MTLCommandQueue, pipeline: MTLRenderPipelineState, room: Int) {
        self.queue = queue
        self.pipeline = pipeline
        self.room = max(1, room)
        super.init(frame: frame)
        isOpaque = false
        let scale = UIScreen.main.scale
        if let metal = layer as? CAMetalLayer {
            metal.device = device
            metal.pixelFormat = .bgra8Unorm
            metal.framebufferOnly = true
            metal.isOpaque = false
            metal.contentsScale = scale
            metal.drawableSize = CGSize(width: frame.width * scale, height: frame.height * scale)
        }
        for _ in 0..<3 {
            if let buffer = device.makeBuffer(length: self.room * MemoryLayout<MetalItem>.stride, options: .storageModeShared) {
                buffers.append(buffer)
            }
        }
    }

    required init?(coder: NSCoder) { fatalError("not used") }

    /// Fills the items in place and draws them.
    func draw(count: Int, time: Double, fill: (UnsafeMutablePointer<MetalItem>) -> Void) {
        guard buffers.count == 3, free.wait(timeout: .now() + 1) == .success else { return }
        turn = (turn + 1) % 3
        let buffer = buffers[turn]
        let shown = min(count, room)
        fill(buffer.contents().bindMemory(to: MetalItem.self, capacity: room))
        render(time: time) { encoder in
            encoder.setVertexBuffer(buffer, offset: 0, index: 0)
            encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4, instanceCount: shown)
        }
    }

    func drawFull(time: Double, textures: [MTLTexture] = []) {
        guard free.wait(timeout: .now() + 1) == .success else { return }
        render(time: time) { encoder in
            for (index, texture) in textures.enumerated() { encoder.setFragmentTexture(texture, index: index) }
            encoder.drawPrimitives(type: .triangleStrip, vertexStart: 0, vertexCount: 4)
        }
    }

    private func render(time: Double, _ body: (MTLRenderCommandEncoder) -> Void) {
        let free = self.free
        guard let metal = layer as? CAMetalLayer, let drawable = metal.nextDrawable(), let commands = queue.makeCommandBuffer() else {
            free.signal()
            return
        }
        let pass = MTLRenderPassDescriptor()
        let target: MTLRenderPassColorAttachmentDescriptor = pass.colorAttachments[0]
        target.texture = drawable.texture
        target.loadAction = .clear
        target.storeAction = .store
        target.clearColor = MTLClearColor(red: 0, green: 0, blue: 0, alpha: 0)
        guard let encoder = commands.makeRenderCommandEncoder(descriptor: pass) else {
            free.signal()
            return
        }
        var scene = MetalScene(size: SIMD2<Float>(Float(bounds.width), Float(bounds.height)), time: Float(time))
        encoder.setRenderPipelineState(pipeline)
        encoder.setVertexBytes(&scene, length: MemoryLayout<MetalScene>.stride, index: 1)
        encoder.setFragmentBytes(&scene, length: MemoryLayout<MetalScene>.stride, index: 1)
        body(encoder)
        encoder.endEncoding()
        commands.addCompletedHandler { _ in free.signal() }
        commands.present(drawable)
        commands.commit()
    }
}
