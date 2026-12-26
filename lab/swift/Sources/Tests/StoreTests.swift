import Foundation
import Security
import SQLite3

@MainActor
enum StoreTests {
    static func keys(_ c: Ctx) async throws {
        c.note("UserDefaults with a suite of its own; it answers from memory and writes to disk by itself later")
        guard let store = UserDefaults(suiteName: "lab.keys") else { throw Stop.fail("no UserDefaults suite") }
        defer { store.removePersistentDomain(forName: "lab.keys") }
        for round in 0..<5 {
            var start = clockNow()
            for i in 0..<500 { store.set("value \(round)-\(i)", forKey: "key\(i)") }
            c.sample("write_ms", milliseconds(since: start))
            start = clockNow()
            for i in 0..<500 where store.string(forKey: "key\(i)") != "value \(round)-\(i)" {
                throw Stop.fail("key\(i) came back changed")
            }
            c.sample("read_ms", milliseconds(since: start))
            await pause(0.05)
        }
    }

    static func file(_ c: Ctx) async throws {
        c.note("Data.write and Data(contentsOf:) in the documents folder")
        try FileManager.default.createDirectory(at: RunStore.folder, withIntermediateDirectories: true)
        let place = RunStore.folder.appendingPathComponent("ten.bin")
        defer { try? FileManager.default.removeItem(at: place) }
        var bytes = [UInt8](repeating: 0, count: 10 * 1024 * 1024)
        for i in 0..<bytes.count { bytes[i] = UInt8(truncatingIfNeeded: i &* 31 &+ (i >> 8)) }
        let data = Data(bytes)
        for _ in 0..<5 {
            var start = clockNow()
            try data.write(to: place)
            c.sample("write_ms", milliseconds(since: start))
            start = clockNow()
            let back = try Data(contentsOf: place)
            c.sample("read_ms", milliseconds(since: start))
            if back != data { throw Stop.fail("the file came back changed") }
            try FileManager.default.removeItem(at: place)
            await pause(0.05)
        }
    }

    static func sql(_ c: Ctx) async throws {
        c.note("the system's SQLite (\(String(cString: sqlite3_libversion()))) with prepared statements. find_ms is for all 200 look-ups")
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("lab-sql", isDirectory: true)
        try? FileManager.default.removeItem(at: folder)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let base = try Database(folder.appendingPathComponent("lab.db").path)
        defer { base.close() }
        try base.run("CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL)")
        try base.run("CREATE INDEX people_name ON people (name)")

        var start = clockNow()
        try base.run("BEGIN")
        let insert = try base.prepare("INSERT INTO people (name, score) VALUES (?, ?)")
        for i in 0..<5000 {
            base.bind(insert, 1, "person\(i)")
            sqlite3_bind_int64(insert, 2, Int64(i))
            if sqlite3_step(insert) != SQLITE_DONE { throw base.trouble() }
            sqlite3_reset(insert)
        }
        sqlite3_finalize(insert)
        try base.run("COMMIT")
        c.metric("insert_ms", milliseconds(since: start))

        start = clockNow()
        let find = try base.prepare("SELECT score FROM people WHERE name = ?")
        for i in 0..<200 {
            let wanted = (i * 7919) % 5000
            base.bind(find, 1, "person\(wanted)")
            if sqlite3_step(find) != SQLITE_ROW || sqlite3_column_int64(find, 0) != Int64(wanted) { throw Stop.fail("person\(wanted) was not found") }
            sqlite3_reset(find)
        }
        sqlite3_finalize(find)
        c.metric("find_ms", milliseconds(since: start))

        start = clockNow()
        let add = try base.prepare("SELECT SUM(score) FROM people")
        guard sqlite3_step(add) == SQLITE_ROW else { throw base.trouble() }
        let sum = sqlite3_column_int64(add, 0)
        sqlite3_finalize(add)
        c.metric("sum_ms", milliseconds(since: start))
        if sum != 12_497_500 { throw Stop.fail("the sum is \(sum), not 12497500") }
    }

    static func secret(_ c: Ctx) async throws {
        c.note("Keychain (SecItemAdd, SecItemCopyMatching, SecItemDelete)")
        let key: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: "com.example.lab.swift",
            kSecAttrAccount as String: "secret",
        ]
        SecItemDelete(key as CFDictionary)
        for round in 0..<20 {
            let secret = Data("secret \(round)".utf8)
            let start = clockNow()
            var add = key
            add[kSecValueData as String] = secret
            try check(SecItemAdd(add as CFDictionary, nil), "write")
            var question = key
            question[kSecReturnData as String] = true
            question[kSecMatchLimit as String] = kSecMatchLimitOne
            var answer: CFTypeRef?
            try check(SecItemCopyMatching(question as CFDictionary, &answer), "read")
            if (answer as? Data) != secret { throw Stop.fail("the secret came back changed") }
            try check(SecItemDelete(key as CFDictionary), "delete")
            c.sample("round_ms", milliseconds(since: start))
        }
    }

    private static func check(_ status: OSStatus, _ what: String) throws {
        if status == errSecSuccess { return }
        let text = (SecCopyErrorMessageString(status, nil) as String?) ?? "unknown error"
        throw Stop.fail("keychain \(what): \(text) (\(status))")
    }

    static func keep(_ c: Ctx) async throws {
        c.note("UserDefaults, read when the app starts")
        let store = UserDefaults.standard
        store.set(c.run, forKey: "lab.lastRun")
        guard let last = Runner.shared.previousRun else {
            throw Stop.skip("nothing was saved before: open the app once more and run this again")
        }
        c.metric("kept", 1)
        c.note("found \(last)")
    }
}

/// The few SQLite calls the test needs.
final class Database {
    private var handle: OpaquePointer?
    private static let copied = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    init(_ path: String) throws {
        if sqlite3_open(path, &handle) != SQLITE_OK { throw trouble() }
    }

    func trouble() -> Stop {
        Stop.fail("SQLite: " + (handle.map { String(cString: sqlite3_errmsg($0)) } ?? "no database"))
    }

    func run(_ sql: String) throws {
        if sqlite3_exec(handle, sql, nil, nil, nil) != SQLITE_OK { throw trouble() }
    }

    func prepare(_ sql: String) throws -> OpaquePointer? {
        var statement: OpaquePointer?
        if sqlite3_prepare_v2(handle, sql, -1, &statement, nil) != SQLITE_OK { throw trouble() }
        return statement
    }

    func bind(_ statement: OpaquePointer?, _ index: Int32, _ text: String) {
        sqlite3_bind_text(statement, index, text, -1, Database.copied)
    }

    func close() {
        sqlite3_close(handle)
        handle = nil
    }
}
