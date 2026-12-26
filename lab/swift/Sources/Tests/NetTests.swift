import Foundation
import UIKit

struct NetPlace: Codable {
    let city: String
    let lat: Double
    let lng: Double
}

struct NetItem: Codable {
    let id: Int
    let name: String
    let email: String
    let active: Bool
    let score: Double
    let age: Int
    let created: String
    let tags: [String]
    let place: NetPlace
    let note: String?
}

struct NetAnswer: Codable {
    let n: Int
    let items: [NetItem]
}

struct NetCount: Codable { let count: Int }
struct NetUpload: Codable { let bytes: Int }

@MainActor
enum NetTests {
    private static func session(_ timeout: Double = 30, connections: Int = 6) -> URLSession {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = timeout
        config.httpMaximumConnectionsPerHost = connections
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config)
    }

    nonisolated static func get(_ session: URLSession, _ url: URL) async throws -> Data {
        let (data, response) = try await session.data(from: url)
        let code = (response as? HTTPURLResponse)?.statusCode ?? 0
        if code != 200 { throw Stop.fail("status \(code) from \(url.path)") }
        return data
    }

    static func small(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession and Codable")
        let session = NetTests.session()
        let url = c.collector.url("/net/json?n=1")
        for _ in 0..<50 {
            if c.dead { return }
            let start = clockNow()
            let answer = try JSONDecoder().decode(NetAnswer.self, from: try await get(session, url))
            c.sample("each_ms", milliseconds(since: start))
            if answer.items.count != 1 { throw Stop.fail("expected one record, got \(answer.items.count)") }
        }
    }

    static func many(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession, 40 tasks in a group, six connections at a time as is the default on iOS")
        let session = NetTests.session()
        let url = c.collector.url("/net/json?n=20")
        let start = clockNow()
        let counts: [Int] = try await withThrowingTaskGroup(of: Int.self) { group in
            for _ in 0..<40 {
                group.addTask { try JSONDecoder().decode(NetAnswer.self, from: try await get(session, url)).items.count }
            }
            var all: [Int] = []
            for try await count in group { all.append(count) }
            return all
        }
        c.metric("all_ms", milliseconds(since: start))
        if counts.count != 40 || counts.contains(where: { $0 != 20 }) { throw Stop.fail("not every answer had 20 records") }
    }

    /// Text and parsing, both away from the main thread as an app would do it.
    nonisolated static func bigRound(_ session: URLSession, _ url: URL) async throws -> (text: Double, parse: Double) {
        let start = clockNow()
        let data = try await get(session, url)
        let text = String(decoding: data, as: UTF8.self)
        let read = milliseconds(since: start)
        if text.utf8.count != data.count { throw Stop.fail("the text is not whole") }
        let begin = clockNow()
        let answer = try JSONDecoder().decode(NetAnswer.self, from: data)
        let parse = milliseconds(since: begin)
        if answer.items.count != 20_000 || answer.items.last?.id != 20_000 { throw Stop.fail("not all 20,000 records came") }
        return (read, parse)
    }

    static func big(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession; JSONDecoder into Codable structs, on a background thread")
        let session = NetTests.session()
        let url = c.collector.url("/net/json?n=20000")
        for _ in 0..<5 {
            if c.dead { return }
            let round = try await bigRound(session, url)
            c.sample("text_ms", round.text)
            c.sample("parse_ms", round.parse)
        }
    }

    static func smooth(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("the square is turned on the main thread on every frame; loading and JSONDecoder run on a background thread")
        let square = Square.add(c)
        let session = NetTests.session()
        let url = c.collector.url("/net/json?n=20000")
        var finished = false
        var trouble: Error?
        let work = Task { @MainActor in
            do {
                try await Task.sleep(nanoseconds: 400_000_000)
                let began = clockNow()
                var rounds = 0
                while rounds < 2 || milliseconds(since: began) < 1500 {
                    rounds += 1
                    _ = try await bigRound(session, url)
                }
            } catch { trouble = error }
            finished = true
        }
        await c.motion(60, stop: { finished }) { t, _ in Square.turn(square, t) }
        await work.value
        if let trouble { throw trouble }
    }

    static func up(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession.upload(for:from:)")
        let session = NetTests.session()
        var request = URLRequest(url: c.collector.url("/net/upload"))
        request.httpMethod = "POST"
        request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
        let size = 5 * 1024 * 1024
        let body = Data((0..<size).map { UInt8(truncatingIfNeeded: $0 &* 31) })
        for _ in 0..<3 {
            let start = clockNow()
            let (data, _) = try await session.upload(for: request, from: body)
            c.sample("up_ms", milliseconds(since: start))
            let bytes = try JSONDecoder().decode(NetUpload.self, from: data).bytes
            if bytes != size { throw Stop.fail("sent \(size) bytes, the server counted \(bytes)") }
        }
    }

    static func stop(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("Task.cancel() around URLSession.data(from:)")
        let session = NetTests.session()
        let counter = c.collector.url("/net/aborted")
        let before = try JSONDecoder().decode(NetCount.self, from: try await get(session, counter)).count
        let url = c.collector.url("/net/delay?ms=5000")
        let call = Task { () -> Bool in // true when an answer was heard
            do {
                _ = try await get(session, url)
                return true
            } catch { return false }
        }
        await pause(0.1)
        call.cancel()
        let heard = await call.value
        await pause(0.4)
        let after = try JSONDecoder().decode(NetCount.self, from: try await get(session, counter)).count
        let stopped = !heard && after > before
        c.metric("stopped", stopped ? 1 : 0)
        if !stopped { throw Stop.fail(heard ? "the answer still came" : "the server did not notice that the call was cancelled") }
    }

    static func errors(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSession throws for a dead port and a timeout, the status is checked by hand, JSONDecoder throws for broken JSON")
        let session = NetTests.session(1)
        var handled = 0
        var missed: [String] = []
        let dead = URL(string: "http://127.0.0.1:1/") ?? c.collector.url("/")
        let calls: [(String, URL)] = [
            ("404", c.collector.url("/net/status?code=404")), ("500", c.collector.url("/net/status?code=500")),
            ("dead port", dead), ("timeout", c.collector.url("/net/delay?ms=5000")), ("broken JSON", c.collector.url("/net/broken")),
        ]
        for (name, url) in calls {
            do {
                let data = try await get(session, url)
                _ = try JSONDecoder().decode(NetAnswer.self, from: data)
                missed.append(name)
            } catch { handled += 1 }
        }
        c.metric("handled", Double(handled))
        if !missed.isEmpty { throw Stop.fail("no error for " + missed.joined(separator: ", ")) }
    }

    static func socket(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSessionWebSocketTask")
        let task = session().webSocketTask(with: c.collector.socketURL("/net/ws"))
        task.resume()
        defer { task.cancel(with: .normalClosure, reason: nil) }
        for i in 0..<200 {
            if c.dead { return }
            let start = clockNow()
            try await task.send(.string("echo \(i)"))
            let answer = try await task.receive()
            c.sample("echo_ms", milliseconds(since: start))
            guard case .string(let text) = answer, text == "echo \(i)" else { throw Stop.fail("echo \(i) came back changed") }
        }
    }

    static func stream(_ c: Ctx) async throws {
        try c.needCollector()
        c.note("URLSessionDataDelegate; a part counts as separate when it came at least 10 ms after the one before")
        let listener = StreamListener()
        let session = URLSession(configuration: .ephemeral, delegate: listener, delegateQueue: nil)
        session.dataTask(with: c.collector.url("/net/stream")).resume()
        let ended = await c.until(15) { listener.ended }
        session.invalidateAndCancel()
        let times = listener.times
        guard ended, let first = times.first else { throw Stop.fail(listener.trouble ?? "the stream did not end within 15 s") }
        var parts = 1
        for i in 1..<max(1, times.count) where times[i] - times[i - 1] >= 10 { parts += 1 }
        c.metric("parts", Double(parts))
        c.metric("first_ms", first)
        if let trouble = listener.trouble { throw Stop.fail(trouble) }
    }
}

private final class StreamListener: NSObject, URLSessionDataDelegate, @unchecked Sendable {
    private let lock = NSLock()
    private let start = clockNow()
    private var heard: [Double] = []
    private var over = false
    private var wrong: String?

    var times: [Double] { lock.lock(); defer { lock.unlock() }; return heard }
    var ended: Bool { lock.lock(); defer { lock.unlock() }; return over }
    var trouble: String? { lock.lock(); defer { lock.unlock() }; return wrong }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        lock.lock()
        heard.append(milliseconds(since: start))
        lock.unlock()
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        lock.lock()
        wrong = error?.localizedDescription
        over = true
        lock.unlock()
    }
}

/// The square that shows whether the main thread is free.
@MainActor
enum Square {
    static func add(_ c: Ctx) -> UIView {
        let view = UIView(frame: CGRect(x: c.size.width / 2 - 50, y: c.size.height / 2 - 70, width: 100, height: 100))
        view.backgroundColor = Look.accent
        view.layer.cornerRadius = 20
        c.stage.addSubview(view)
        return view
    }

    static func turn(_ view: UIView, _ t: Double) {
        view.transform = CGAffineTransform(rotationAngle: CGFloat((t * 2 * Double.pi).truncatingRemainder(dividingBy: 2 * Double.pi)))
    }
}
