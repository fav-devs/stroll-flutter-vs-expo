import UIKit

/// The few looks and words the app needs.
enum Look {
    static let accent = UIColor(red: 0x5B / 255, green: 0x3D / 255, blue: 0xF5 / 255, alpha: 1)

    static func word(_ status: String?) -> String {
        switch status {
        case "pass": return "Passed"
        case "fail": return "Failed"
        case "look": return "Looked at"
        case "unsupported": return "Not possible"
        case "skip": return "Skipped"
        default: return "Not run"
        }
    }

    static func color(_ status: String?) -> UIColor {
        switch status {
        case "pass": return .systemGreen
        case "fail": return .systemRed
        case "look": return .systemBlue
        case "unsupported": return .systemOrange
        default: return .secondaryLabel
        }
    }

    static func hex(_ value: UInt32) -> UIColor {
        UIColor(red: CGFloat((value >> 16) & 255) / 255, green: CGFloat((value >> 8) & 255) / 255,
                blue: CGFloat(value & 255) / 255, alpha: 1)
    }

    /// Eight friendly colors for squares and cards.
    static let palette: [UIColor] = [
        Look.hex(0x5B3DF5), Look.hex(0xFF5A2A), Look.hex(0x1B8CF8), Look.hex(0x19A974),
        Look.hex(0xF5B83D), Look.hex(0xA3123A), Look.hex(0x0FA3B1), Look.hex(0xE0479E),
    ]

    static func number(_ value: Double) -> String {
        if abs(value) >= 100 { return String(format: "%.0f", value) }
        return String(format: abs(value) >= 10 ? "%.1f" : "%.2f", value)
    }

    static func median(_ values: [Double]) -> Double {
        let sorted = values.sorted()
        guard !sorted.isEmpty else { return 0 }
        return sorted[sorted.count / 2]
    }

    static func describe(_ r: TestResult, _ info: TestInfo) -> String {
        var lines: [String] = ["\(r.id): \(word(r.status))"]
        if !r.reason.isEmpty { lines.append(r.reason) }
        for (name, value) in r.metrics.sorted(by: { $0.key < $1.key }) {
            lines.append("\(name): \(number(value)) \(info.units[name] ?? "")")
        }
        for (name, values) in r.samples.sorted(by: { $0.key < $1.key }) {
            lines.append("\(name): \(number(median(values))) \(info.units[name] ?? "") in the middle of \(values.count)")
        }
        let steps = r.frames.sorted { (Int($0.key) ?? 0) < (Int($1.key) ?? 0) }
        for (name, values) in steps {
            let total = values.reduce(0, +)
            let rate = total > 0 ? Double(values.count) / total * 1000 : 0
            let label = name == "all" ? "frames" : "frames, \(name)"
            lines.append("\(label): \(number(rate)) per second, worst \(number(values.max() ?? 0)) ms")
        }
        if !r.notes.isEmpty { lines.append(r.notes) }
        return lines.joined(separator: "\n")
    }
}
