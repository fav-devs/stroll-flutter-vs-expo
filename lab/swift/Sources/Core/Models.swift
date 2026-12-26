import Foundation

struct TestResult: Codable {
    var id: String
    var status: String
    var how: String
    var ms: Double
    var reason: String
    var notes: String
    var metrics: [String: Double]
    var samples: [String: [Double]]
    var frames: [String: [Double]]
    var frame_source: String?
}

struct ScreenFacts: Codable {
    var width: Double
    var height: Double
    var dpr: Double
    var hz: Double
}

struct LabRun: Codable {
    var schema: Int = 1
    var app: String = "swift"
    var run: String
    var framework: String
    var mode: String
    var platform: String = "ios"
    var os: String
    var device: String
    var simulator: Bool
    var screen: ScreenFacts
    var started: String
    var done: Bool = false
    var tests: [TestResult] = []
}

struct Plan {
    var auto: Bool = false
    var only: [String] = []
    var skip: [String] = []
    var relaunch: Bool = false

    init() {}

    init(json: [String: Any]) {
        auto = (json["auto"] as? Bool) ?? false
        only = (json["only"] as? [String]) ?? []
        skip = (json["skip"] as? [String]) ?? []
        relaunch = (json["relaunch"] as? Bool) ?? false
    }
}

/// Ends a test early with an ordinary result.
struct Stop: Error, LocalizedError {
    let status: String
    let reason: String
    var errorDescription: String? { reason }

    static func fail(_ reason: String) -> Stop { Stop(status: "fail", reason: reason) }
    static func skip(_ reason: String) -> Stop { Stop(status: "skip", reason: reason) }
    static func unsupported(_ reason: String) -> Stop { Stop(status: "unsupported", reason: reason) }
    static let noCollector = Stop(status: "skip", reason: "no collector")
}

/// The generator every app shares: seed = seed * 48271 mod 2147483647.
struct Generator {
    private var seed: Int = 1

    mutating func next() -> Int {
        seed = (seed * 48271) % 2147483647
        return seed
    }

    /// A number from 0 up to 1.
    mutating func unit() -> Double { Double(next()) / 2147483647.0 }
}

func clean(_ value: Double) -> Double {
    guard value.isFinite else { return 0 }
    return (value * 1000).rounded() / 1000
}

func milliseconds(since start: UInt64) -> Double {
    Double(DispatchTime.now().uptimeNanoseconds - start) / 1_000_000
}

func clockNow() -> UInt64 { DispatchTime.now().uptimeNanoseconds }

/// Sleeps without throwing. Returns at once when the task is cancelled.
func pause(_ seconds: Double) async {
    try? await Task.sleep(nanoseconds: UInt64(max(0, seconds) * 1_000_000_000))
}
