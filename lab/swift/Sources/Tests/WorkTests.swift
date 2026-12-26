import UIKit

@MainActor
enum WorkTests {
    /// One warm-up, then ten rounds on the main thread.
    private static func rounds(_ c: Ctx, _ name: String = "ms", _ body: () throws -> Void) async throws {
        try body()
        for _ in 0..<10 {
            if c.dead { return }
            let start = clockNow()
            try body()
            c.sample(name, milliseconds(since: start))
            await pause(0.01)
        }
    }

    static func primes(_ c: Ctx) async throws {
        c.note("Swift, [UInt8]")
        try await rounds(c) {
            let count = Algorithms.primes()
            if count != 148_933 { throw Stop.fail("counted \(count) primes, not 148933") }
        }
    }

    static func sort(_ c: Ctx) async throws {
        c.note("Swift, Array.sorted() on [Int]")
        let numbers = Algorithms.numbers(200_000)
        try await rounds(c) {
            let sorted = numbers.sorted()
            for i in 1..<sorted.count where sorted[i - 1] > sorted[i] { throw Stop.fail("the numbers are not in order") }
        }
    }

    static func matrix(_ c: Ctx) async throws {
        c.note("Swift, [Double] in one row, no Accelerate")
        let n = 160
        let a = Algorithms.matrix(n, seed: 3)
        let b = Algorithms.matrix(n, seed: 11)
        var wanted: Double = 0
        for k in 0..<n { wanted += a[5 * n + k] * b[k * n + 7] }
        try await rounds(c) {
            let out = Algorithms.multiply(a, b, n)
            if abs(out[5 * n + 7] - wanted) > 1e-6 { throw Stop.fail("the product is wrong") }
        }
    }

    static func text(_ c: Ctx) async throws {
        var random = Generator()
        let words = (0..<50_000).map { _ in "w\(random.next() % 5000)" }
        var distinct = 0
        try await rounds(c) {
            let result = Algorithms.text(words)
            if result.words != 50_000 { throw Stop.fail("\(result.words) words came back") }
            distinct = result.distinct
        }
        c.note("Swift, joined, split and a Dictionary; \(distinct) distinct words")
    }

    static func bridge(_ c: Ctx) async throws {
        c.note("ProcessInfo.systemUptime, an ordinary call: Swift has no bridge to cross. Ten rounds of 1000")
        let info = ProcessInfo.processInfo
        var last: TimeInterval = 0
        for _ in 0..<10 {
            let start = clockNow()
            for _ in 0..<1000 {
                let now = info.systemUptime
                if now < last { throw Stop.fail("the clock ran backwards") }
                last = now
            }
            c.sample("each_us", milliseconds(since: start)) // ms for 1000 calls is µs for one
            await pause(0.01)
        }
    }

    static func away(_ c: Ctx) async throws {
        c.note("Task.detached; the square is turned on the main thread on every frame. At least 10 rounds, and for 1.5 s, so that there are frames to measure")
        let square = Square.add(c)
        let progress = Progressing()
        let work = Task.detached(priority: .userInitiated) {
            _ = Algorithms.primes()
            try? await Task.sleep(nanoseconds: 400_000_000)
            let began = clockNow()
            var rounds = 0
            while rounds < 10 || milliseconds(since: began) < 1500 {
                rounds += 1
                let start = clockNow()
                let count = Algorithms.primes()
                progress.add(milliseconds(since: start), right: count == 148_933)
            }
            progress.end()
        }
        await c.motion(60, stop: { progress.ended }) { t, _ in Square.turn(square, t) }
        await work.value
        for time in progress.times { c.sample("ms", time) }
        if !progress.right { throw Stop.fail("the number of primes is wrong") }
        if (c.frames["all"] ?? []).count < 20 { c.note("the work was over so soon that there are few frames") }
    }
}

private final class Progressing: @unchecked Sendable {
    private let lock = NSLock()
    private var list: [Double] = []
    private var good = true
    private var over = false

    func add(_ time: Double, right: Bool) {
        lock.lock()
        list.append(time)
        good = good && right
        lock.unlock()
    }

    func end() { lock.lock(); over = true; lock.unlock() }
    var ended: Bool { lock.lock(); defer { lock.unlock() }; return over }
    var times: [Double] { lock.lock(); defer { lock.unlock() }; return list }
    var right: Bool { lock.lock(); defer { lock.unlock() }; return good }
}
