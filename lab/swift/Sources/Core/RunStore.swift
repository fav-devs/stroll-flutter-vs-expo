import Foundation

/// Documents/lab/<run>.json, visible in the Files app.
enum RunStore {
    static var folder: URL {
        let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
        return documents.appendingPathComponent("lab", isDirectory: true)
    }

    static func file(_ run: String) -> URL { folder.appendingPathComponent(run + ".json") }

    static func encode(_ run: LabRun) -> Data? {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.sortedKeys, .withoutEscapingSlashes]
        return try? encoder.encode(run)
    }

    static func write(_ data: Data, run: String) {
        try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        try? data.write(to: file(run), options: .atomic)
    }

    /// How many results lie in all the saved runs.
    static func countSaved() -> Int {
        struct Slim: Decodable {
            struct Item: Decodable { let id: String }
            let tests: [Item]
        }
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        var count = 0
        for url in files where url.pathExtension == "json" {
            guard let data = try? Data(contentsOf: url) else { continue }
            count += (try? JSONDecoder().decode(Slim.self, from: data))?.tests.count ?? 0
        }
        return count
    }

    /// The newest saved run, for sharing before anything ran in this one.
    static func newestFile() -> URL? {
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        return files.filter { $0.pathExtension == "json" }.max { $0.lastPathComponent < $1.lastPathComponent }
    }
}
