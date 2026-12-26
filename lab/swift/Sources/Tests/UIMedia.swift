import AVKit
import MapKit
import UIKit
import WebKit

@MainActor
private final class MapWatcher: NSObject, MKMapViewDelegate {
    let ready = Gate<Bool>()

    nonisolated func mapViewDidFinishRenderingMap(_ mapView: MKMapView, fullyRendered: Bool) {
        Task { @MainActor in self.ready.open(fullyRendered) }
    }
}

@MainActor
private final class WebWatcher: NSObject, WKNavigationDelegate {
    let ready = Gate<String>()

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { ready.open("") }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        ready.open(error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        ready.open(error.localizedDescription)
    }
}

@MainActor
enum UIMedia {
    static func map(_ c: Ctx) async throws {
        c.note("MKMapView, ready means mapViewDidFinishRenderingMap")
        let watcher = MapWatcher()
        let start = clockNow()
        let map = MKMapView(frame: c.stage.bounds)
        map.delegate = watcher
        let place = CLLocationCoordinate2D(latitude: 51.5072, longitude: -0.1276)
        map.setRegion(MKCoordinateRegion(center: place, latitudinalMeters: 4000, longitudinalMeters: 4000), animated: false)
        let pin = MKPointAnnotation()
        pin.coordinate = place
        pin.title = "London"
        map.addAnnotation(pin)
        c.stage.addSubview(map)
        let whole = await watcher.ready.wait(seconds: 12, otherwise: false)
        let time = milliseconds(since: start)
        if whole { c.metric("ready_ms", time) } else { c.note("the map did not say that it was fully drawn within 12 s") }
        await c.settle(0.6)
        await c.shot("show")
        withExtendedLifetime(watcher) {}
    }

    static func web(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("WKWebView, ready means didFinish")
        let watcher = WebWatcher()
        let start = clockNow()
        let web = WKWebView(frame: c.stage.bounds)
        web.navigationDelegate = watcher
        c.stage.addSubview(web)
        web.load(URLRequest(url: c.collector.url("/page")))
        let trouble = await watcher.ready.wait(seconds: 12, otherwise: "the page did not load within 12 s")
        if !trouble.isEmpty { throw Stop.fail(trouble) }
        c.metric("ready_ms", milliseconds(since: start))
        await c.settle(0.6)
        await c.shot("show")
    }

    static func video(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("AVPlayerViewController, ready means isReadyForDisplay")
        let start = clockNow()
        let player = AVPlayer(url: c.collector.url("/img/clip.mp4"))
        player.isMuted = true
        let screen = AVPlayerViewController()
        screen.player = player
        c.page.embed(screen)
        let ready = await c.until(12) { screen.isReadyForDisplay }
        if !ready { throw Stop.fail(player.currentItem?.error?.localizedDescription ?? "no picture within 12 s") }
        c.metric("ready_ms", milliseconds(since: start))
        player.play()
        await c.settle(0.6)
        player.pause()
        await c.shot("show")
    }
}
