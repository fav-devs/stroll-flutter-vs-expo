// node catalogue.gen.mjs: writes Sources/Core/Catalogue.swift from ../catalogue.mjs.
import { writeFileSync } from 'node:fs'
import { groups, tests } from '../catalogue.mjs'
const q = s => JSON.stringify(s)
let out = `// Written by catalogue.gen.mjs from lab/catalogue.mjs. Don't edit by hand.
import Foundation

struct TestInfo: Identifiable, Hashable {
    let id: String
    let group: String
    let title: String
    let kind: String
    let does: String
    let units: [String: String]
    let byRunner: Bool
}

struct TestGroup: Identifiable, Hashable {
    let id: String
    let title: String
}

enum Catalogue {
    static let groups: [TestGroup] = [
${Object.entries(groups).map(([id, t]) => `        TestGroup(id: ${q(id)}, title: ${q(t)}),`).join('\n')}
    ]

    static func info(_ id: String) -> TestInfo? { tests.first { $0.id == id } }
    static func inGroup(_ group: String) -> [TestInfo] { tests.filter { $0.group == group } }

    static let tests: [TestInfo] = {
        var all: [TestInfo] = []
${Object.keys(groups).map(g => `        all += ${g}Tests`).join('\n')}
        return all
    }()
`
for (const g of Object.keys(groups)) {
  out += `\n    private static let ${g}Tests: [TestInfo] = [\n`
  for (const t of tests.filter(t => t.group === g)) {
    const units = Object.entries(t.metrics).map(([k, [u]]) => `${q(k)}: ${q(u)}`)
    out += `        TestInfo(id: ${q(t.id)}, group: ${q(g)}, title: ${q(t.title)}, kind: ${q(t.kind)},\n                 does: ${q(t.does)},\n                 units: ${units.length ? '[' + units.join(', ') + ']' : '[:]'}, byRunner: ${t.by === 'runner'}),\n`
  }
  out += '    ]\n'
}
writeFileSync(new URL('Sources/Core/Catalogue.swift', import.meta.url), out + '}\n')
console.log(tests.length, 'tests')
