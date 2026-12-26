import Foundation

/// The same plain algorithms in every app.
enum Algorithms {
    static func primes(below limit: Int = 2_000_000) -> Int {
        var crossed = [UInt8](repeating: 0, count: limit)
        var count = 0
        for i in 2..<limit where crossed[i] == 0 {
            count += 1
            if i * i < limit {
                var j = i * i
                while j < limit {
                    crossed[j] = 1
                    j += i
                }
            }
        }
        return count
    }

    static func numbers(_ count: Int) -> [Int] {
        var random = Generator()
        return (0..<count).map { _ in random.next() }
    }

    static func matrix(_ n: Int, seed: Int) -> [Double] {
        (0..<(n * n)).map { Double(($0 * 7 + seed) % 97) / 9.7 }
    }

    static func multiply(_ a: [Double], _ b: [Double], _ n: Int) -> [Double] {
        var out = [Double](repeating: 0, count: n * n)
        for i in 0..<n {
            for j in 0..<n {
                var sum: Double = 0
                for k in 0..<n { sum += a[i * n + k] * b[k * n + j] }
                out[i * n + j] = sum
            }
        }
        return out
    }

    /// Joins, splits and counts. Gives back the number of words and of distinct ones.
    static func text(_ words: [String]) -> (words: Int, distinct: Int) {
        let joined = words.joined(separator: " ")
        let parts = joined.split(separator: " ")
        var counts: [Substring: Int] = [:]
        for part in parts { counts[part, default: 0] += 1 }
        return (parts.count, counts.count)
    }
}
