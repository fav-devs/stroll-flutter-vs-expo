/// Which code runs which test.
@MainActor
enum Registry {
    static func body(_ id: String) -> TestBody? {
        if id.hasPrefix("glass.") {
            if #available(iOS 26, *) { return glass[id] }
            return { _ in throw Stop.unsupported("Liquid glass needs iOS 26") }
        }
        return others[id]
    }

    @available(iOS 26, *)
    private static var glass: [String: TestBody] {
        [
            "glass.still": GlassTests.still,
            "glass.move": GlassTests.move,
            "glass.under": GlassTests.under,
            "glass.scale": GlassTests.scale,
            "glass.fade-half": GlassTests.fadeHalf,
            "glass.fade-out": GlassTests.fadeOut,
            "glass.fade-floor": GlassTests.fadeFloor,
            "glass.fade-effect": GlassTests.fadeEffect,
            "glass.mount-faded": GlassTests.mountFaded,
            "glass.remount": GlassTests.remount,
            "glass.screen": GlassTests.screen,
            "glass.sheet": GlassShapes.sheet,
            "glass.scroll": GlassShapes.scroll,
            "glass.clip": GlassShapes.clip,
            "glass.merge": GlassShapes.merge,
            "glass.morph": GlassShapes.morph,
            "glass.touch": GlassShapes.touch,
            "glass.many": GlassShapes.many,
            "glass.dark": GlassShapes.dark,
        ]
    }

    private static let others: [String: TestBody] = {
        var all: [String: TestBody] = [:]
        all["ui.buttons"] = UITests.plain { ButtonsView() }
        all["ui.toggles"] = UITests.plain { TogglesView() }
        all["ui.segmented"] = UITests.plain { SegmentedView() }
        all["ui.progress"] = UITests.plain { ProgressViewTest() }
        all["ui.fields"] = UITests.plain { FieldsView() }
        all["ui.keyboard"] = UITests.keyboard
        all["ui.search"] = UITests.plain({ SearchPage() }, note: "SwiftUI searchable in a NavigationStack", full: true, wait: 0.9)
        all["ui.date"] = UITests.plain({ DatesView() }, wait: 0.9)
        all["ui.picker"] = UITests.plain { WheelView() }
        all["ui.menu"] = UITests.menu
        all["ui.alert"] = UITests.alert
        all["ui.actions"] = UITests.actions
        all["ui.sheet"] = UITests.sheet
        all["ui.popover"] = UITests.popover
        all["ui.tabs"] = UITests.tabs
        all["ui.nav"] = UITests.nav
        all["ui.list"] = UITests.plain { ListPage() }
        all["ui.refresh"] = UITests.refresh
        all["ui.color"] = UITests.plain { ColorWellView() }
        all["ui.pages"] = UITests.plain { PagesView() }
        all["ui.map"] = UIMedia.map
        all["ui.web"] = UIMedia.web
        all["ui.video"] = UIMedia.video
        all["ui.symbols"] = UITests.plain({ SymbolsView() }, note: "SwiftUI Image(systemName:), the bell bounced with symbolEffect", wait: 1.2)
        all["ui.dark"] = UITests.dark
        all["ui.type"] = UITests.textSize
        all["ui.rtl"] = UITests.plain({ ListPage(arabic: true) }, note: "SwiftUI with layoutDirection rightToLeft")
        all["ui.mount"] = UITests.mount
        all["ui.share"] = UIByHand.share
        all["ui.photos"] = UIByHand.photos
        all["ui.files"] = UIByHand.files
        all["ui.haptics"] = UIByHand.haptics
        all["share.hero"] = ShareTests.hero
        all["share.zoom"] = ShareTests.zoom
        all["share.push"] = ShareTests.push
        all["share.many"] = ShareTests.many
        all["share.interrupt"] = ShareTests.interrupt
        all["motion.views"] = MotionTests.views
        all["motion.canvas"] = MotionTests.canvas
        all["motion.springs"] = MotionTests.springs
        all["motion.list"] = MotionLists.list
        all["motion.layout"] = MotionLists.layout
        all["motion.merge"] = MotionTests.merge
        all["motion.combine"] = MotionTests.combine
        all["motion.path"] = MotionTests.path
        all["motion.busy"] = MotionTests.busy
        all["motion.text"] = MotionTests.text
        all["motion.gesture"] = MotionGesture.drag
        all["gpu.blur"] = GPUTests.blur
        all["gpu.shadow"] = GPUTests.shadow
        all["gpu.mask"] = GPUTests.mask
        all["gpu.gradient"] = GPUTests.gradient
        all["gpu.overdraw"] = GPUTests.overdraw
        all["gpu.shader"] = GPUTests.shader
        all["gpu.flip"] = GPUTests.flip
        all["gpu.particles"] = GPUTests.particles
        all["gpu.zoom"] = GPUTests.zoom
        all["image.decode"] = ImageTests.decode
        all["image.grid"] = ImageTests.grid
        all["image.cache"] = ImageTests.cache
        all["image.formats"] = ImageTests.formats
        all["image.shrink"] = ImageTests.shrink
        all["image.bands"] = ImageTests.bands
        all["image.color"] = ImageTests.color
        all["image.text"] = ImageTests.text
        all["image.fade"] = ImageTests.fade
        all["camera.start"] = CameraTests.start
        all["camera.over"] = CameraTests.over
        all["camera.effect"] = CameraTests.effect
        all["camera.photo"] = CameraTests.photo
        all["camera.scan"] = CameraTests.scan
        all["net.small"] = NetTests.small
        all["net.many"] = NetTests.many
        all["net.big"] = NetTests.big
        all["net.smooth"] = NetTests.smooth
        all["net.up"] = NetTests.up
        all["net.stop"] = NetTests.stop
        all["net.errors"] = NetTests.errors
        all["net.socket"] = NetTests.socket
        all["net.stream"] = NetTests.stream
        all["store.keys"] = StoreTests.keys
        all["store.file"] = StoreTests.file
        all["store.sql"] = StoreTests.sql
        all["store.secret"] = StoreTests.secret
        all["store.keep"] = StoreTests.keep
        all["work.primes"] = WorkTests.primes
        all["work.sort"] = WorkTests.sort
        all["work.matrix"] = WorkTests.matrix
        all["work.text"] = WorkTests.text
        all["work.bridge"] = WorkTests.bridge
        all["work.away"] = WorkTests.away
        all["system.clip"] = SystemTests.clip
        all["system.info"] = SystemTests.info
        all["system.notify"] = SystemTests.notify
        all["system.face"] = SystemTests.face
        all["system.place"] = SystemTests.place
        all["system.away"] = SystemTests.away
        all["system.sensor"] = SystemTests.sensor
        all["system.voice"] = SystemTests.voice
        return all
    }()
}
