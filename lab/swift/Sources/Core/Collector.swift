import Foundation

/// Speaks to lab/collector. Every call gives up quietly: the app also works alone.
@MainActor
final class Collector: ObservableObject {
    static let shared = Collector()
    static let standard = "http://127.0.0.1:8790"

    @Published private(set) var alive = false
    @Published private(set) var address: String

    private let session: URLSession

    init() {
        address = UserDefaults.standard.string(forKey: "lab.server") ?? Collector.standard
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForRequest = 10
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        config.httpMaximumConnectionsPerHost = 4
        session = URLSession(configuration: config)
    }

    func use(_ text: String) {
        var value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        if value.isEmpty { value = Collector.standard }
        if !value.contains("://") { value = "http://" + value }
        while value.hasSuffix("/") { value.removeLast() }
        address = value
        UserDefaults.standard.set(value, forKey: "lab.server")
    }

    /// The address of a test file or a call. `path` starts with a slash and may hold a query.
    func url(_ path: String) -> URL {
        URL(string: address + path) ?? URL(string: Collector.standard + path)!
    }

    func socketURL(_ path: String) -> URL {
        var text = address + path
        if text.hasPrefix("https://") { text = "wss://" + text.dropFirst(8) } else if text.hasPrefix("http://") { text = "ws://" + text.dropFirst(7) }
        return URL(string: text) ?? URL(string: "ws://127.0.0.1:8790" + path)!
    }

    @discardableResult
    func hello(run: String) async -> Bool {
        let code = await post("/hello", ["app": "swift", "run": run], timeout: 1.5)
        alive = code == 200
        return alive
    }

    func plan() async -> Plan {
        var request = URLRequest(url: url("/plan?app=swift"))
        request.timeoutInterval = 1.5
        guard let (data, _) = try? await session.data(for: request),
              let json = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return Plan() }
        return Plan(json: json)
    }

    /// Waits for the picture, at most 5 s.
    func shot(run: String, test: String, phase: String, rect: CGRect, dpr: Double) async {
        guard alive else { return }
        let box: [Double] = [Double(rect.minX), Double(rect.minY), Double(rect.width), Double(rect.height)]
        var body: [String: Any] = ["app": "swift", "run": run, "test": test, "phase": phase, "rect": box, "dpr": dpr]
        let code = await post("/shot", body, timeout: 5)
        if code == 400, phase.contains("@") { // a collector that allows only letters, digits and dashes
            body["phase"] = phase.replacingOccurrences(of: "@", with: "-")
            await post("/shot", body, timeout: 5)
        }
    }

    func mark(run: String, test: String, what: String) async {
        guard alive else { return }
        await post("/mark", ["app": "swift", "run": run, "test": test, "what": what], timeout: 0.3)
    }

    func results(_ data: Data) async {
        guard alive else { return }
        await post("/results", data: data, timeout: 10)
    }

    func log(_ text: String) async {
        guard alive else { return }
        await post("/log", ["app": "swift", "text": text], timeout: 1)
    }

    @discardableResult
    private func post(_ path: String, _ body: [String: Any], timeout: Double) async -> Int {
        guard let data = try? JSONSerialization.data(withJSONObject: body) else { return 0 }
        return await post(path, data: data, timeout: timeout)
    }

    @discardableResult
    private func post(_ path: String, data: Data, timeout: Double) async -> Int {
        var request = URLRequest(url: url(path))
        request.httpMethod = "POST"
        request.timeoutInterval = timeout
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = data
        guard let (_, response) = try? await session.data(for: request) else { return 0 }
        return (response as? HTTPURLResponse)?.statusCode ?? 0
    }
}
