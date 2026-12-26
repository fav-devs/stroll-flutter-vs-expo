// node tool/catalogue.mjs: writes src/catalogue.blood from the list all apps share.
import { writeFileSync } from 'node:fs'
import { groups, tests } from '../../catalogue.mjs'

const text = (value) => JSON.stringify(value).replace(/\$/g, '$$$$')
const mine = tests.filter((test) => test.by !== 'runner')
const kinds = { look: '.Look', measure: '.Measure', hand: '.Hand' }
const list = Object.entries(groups).filter(([id]) => mine.some((test) => test.group === id))
writeFileSync(new URL('../src/catalogue.blood', import.meta.url), `/// Written by tool/catalogue.mjs. Don't edit.
namespace app

pub const GROUPS: [(str, str); ${list.length}] = [
${list.map(([id, title]) => `    (${text(id)}, ${text(title)})`).join(',\n')}
]

pub const TESTS: [Info; ${mine.length}] = [
${mine.map((t) => `    Info { id: ${text(t.id)}, group: ${text(t.group)}, title: ${text(t.title)}, kind: ${kinds[t.kind]}, does: ${text(t.does)} }`).join(',\n')}
]
`)
console.log(`${mine.length} tests`)
