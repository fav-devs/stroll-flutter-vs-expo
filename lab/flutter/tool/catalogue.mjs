// node tool/catalogue.mjs > lib/core/catalogue.dart
import { tests, groups } from '../../catalogue.mjs'
const q = s => "'" + s.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\$/g,'\\$') + "'"
let o = "// Made from lab/catalogue.mjs by tool/catalogue.mjs. Don't edit.\nimport 'model.dart';\n\nconst groups = {\n"
for (const [k,v] of Object.entries(groups)) o += `  ${q(k)}: ${q(v)},\n`
o += '};\n\nconst catalogue = [\n'
for (const t of tests) {
  o += `  Entry(${q(t.id)}, ${q(t.title)}, Kind.${t.kind}, ${q(t.does)}`
  if (t.shots.length) o += `, shots: [${t.shots.map(q).join(', ')}]`
  if (t.steps) o += `, steps: [${t.steps.join(', ')}]`
  if (Object.keys(t.metrics).length) o += `, units: {${Object.entries(t.metrics).map(([k,v])=>`${q(k)}: ${q(v[0])}`).join(', ')}}`
  if (t.by) o += `, byRunner: true`
  o += '),\n'
}
console.log(o + '];')
