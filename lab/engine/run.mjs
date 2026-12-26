// node lab/engine/run.mjs lab/results --out lab/results/report     statistics, tables and the report page
// node lab/engine/run.mjs --page some/folder/index.html           only the page, without results, to host beside web builds
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import * as stats from './stats.mjs'
import { decodePng, encodePng, crop, resize, judgeGlass, judgeLeft } from './glass.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SHOT = /^([a-z]+\.[a-z-]+)\.([a-z0-9-]+)(?:@([a-z][a-z0-9-]*))?\.png$/i

const lines = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n').flatMap((l) => { try { return l ? [JSON.parse(l)] : [] } catch { return [] } }) : [])
const json = (file, other) => { try { return JSON.parse(fs.readFileSync(file, 'utf8')) } catch { return other } }

/** Every run below these folders, with what the collector saved beside it. */
export function collect(places, skip) {
  const runs = [], problems = [], seen = new Set()
  // Names go into the report, so they start at the folder that was given and never show the rest of the disk.
  const visit = (p, top) => {
    p = path.resolve(p); if (p === skip || seen.has(p)) return; seen.add(p)
    const s = fs.statSync(p, { throwIfNoEntry: false }); if (!s) { problems.push({ run: p, level: 'error', text: 'There is no such file or folder.' }); return }
    if (s.isDirectory()) { for (const f of fs.readdirSync(p).sort()) if (f !== 'shots' && f !== 'node_modules' && !f.startsWith('.')) visit(path.join(p, f), top); built(p); return }
    if (!p.endsWith('.json') || ['host.json', 'runner.json', 'summary.json', 'runs.json', 'build.json'].includes(path.basename(p))) return
    let data; try { data = JSON.parse(fs.readFileSync(p, 'utf8')) } catch (e) { problems.push({ run: path.relative(top, p), level: 'error', text: `This is not JSON: ${e.message}` }); return }
    const dir = path.dirname(p), mine = path.basename(p) === 'run.json'
    for (const d of Array.isArray(data) ? data : [data]) runs.push({ data: d, name: path.relative(top, p), dir: mine ? dir : null, extra: mine ? { ...json(path.join(dir, 'host.json'), {}), marks: lines(path.join(dir, 'marks.jsonl')), runner: json(path.join(dir, 'runner.json'), []) } : undefined })
  }
  /** build.json beside the results: {app, build_s, size_kb}, written by lab/ci/lab.sh. */
  const built = (dir) => {
    const b = json(path.join(dir, 'build.json'), null), run = b && runs.find((r) => r.data?.app === b.app && r.dir?.startsWith(dir + path.sep)); if (!run) return
    const add = (id, key, v, notes) => { if (v > 0 && !run.extra.runner.some((t) => t.id === id)) run.extra.runner.push({ id, status: 'pass', how: 'none', reason: '', notes, metrics: { [key]: v } }) }
    add('life.build', 's', b.build_s, 'Measured by the build script'); add('life.size', 'mb', b.size_kb / 1024, 'The app folder as it is installed')
  }
  places.forEach((p) => visit(p, path.dirname(path.resolve(p))))
  return { runs, problems }
}

/** Cuts the pictures to the area that matters, makes them small enough for the page and looks for the glass. */
export function pictures(run, out) {
  const from = path.join(run.dir, 'shots'), problems = []; if (!fs.existsSync(from)) return { shots: [], glass: {}, problems }
  const shots = [], stage = {}
  for (const f of fs.readdirSync(from).sort()) {
    const m = SHOT.exec(f); if (!m || !stats.byId.has(m[1])) continue
    const [, test, phase, variant = ''] = m, id = variant ? `${test}@${variant}` : test, about = json(path.join(from, f.replace(/png$/, 'json')), {})
    try {
      let img = decodePng(fs.readFileSync(path.join(from, f)))
      if (about.rect && !about.cropped) { const k = img.width / run.data.screen.width; img = crop(img, ...about.rect.map((v) => v * k)) }
      if (test.startsWith('glass.')) (stage[id] ??= {})[phase] = img
      const most = test.startsWith('image.') ? 1200 : 560, small = img.width > most ? resize(img, most, Math.max(1, Math.round((img.height * most) / img.width))) : img
      const name = `shots/${run.data.app}/${run.data.run}/${id}.${phase}.png`, to = path.join(out, name)
      fs.mkdirSync(path.dirname(to), { recursive: true }); fs.writeFileSync(to, encodePng(small)); shots.push({ test: id, phase, src: name, w: small.width, h: small.height })
    } catch (e) { problems.push({ run: run.data.run, level: 'warning', text: `The picture ${f} can’t be used: ${e.message}` }) }
  }
  const glass = {}, still = stage['glass.still'] ?? {}
  for (const [id, p] of Object.entries(stage)) {
    if (!p.after) continue
    // A variant is compared with its own pictures. Only the bare backdrop may be borrowed from the plain test: it is the same stage.
    const [plain, variant] = id.split('@'), own = variant ? stage[`glass.still@${variant}`] ?? {} : still, none = p.none ?? own.none ?? still.none, regular = own.regular
    if (variant?.startsWith('left') && p.before) glass[id] = { ...judgeLeft(p.before, p.after, none), against: 'before' }
    else if (p.before) glass[id] = { ...judgeGlass(p.before, p.after, none), against: 'before' }
    // These two come back to the same place but have no picture of their own from before.
    else if (['glass.scale', 'glass.mount-faded'].includes(plain) && regular) glass[id] = { ...judgeGlass(regular, p.after, none), against: 'glass at rest' }
  }
  return { shots, glass, problems }
}

/** report.html with the code (and the results, if any) written into it, so that it needs no other file. */
export function page(data) {
  const bare = (f) => fs.readFileSync(path.join(HERE, f), 'utf8').replace(/^import .*$/gm, '').replace(/^export \{.*\}.*$/gm, '').replace(/^export /gm, '')
  const code = `const { tests, groups } = (() => {\n${bare('../catalogue.mjs')}\nreturn { tests, groups } })()\nconst S = (() => {\n${bare('stats.mjs')}\nreturn { ${Object.keys(stats).join(', ')} } })()`
  const html = fs.readFileSync(path.join(HERE, 'report.html'), 'utf8'), line = "import * as S from './stats.mjs'"
  if (!html.includes(line) || !html.includes('<script type="application/json" id="data"></script>')) throw new Error('report.html has lost the places to write into')
  return html.replace(line, () => code).replace('id="data"></script>', () => `id="data">${data ? JSON.stringify(data).replaceAll('<', '\\u003c') : ''}</script>`)
}

export function report(places, out) {
  out = path.resolve(out); fs.mkdirSync(out, { recursive: true }); fs.rmSync(path.join(out, 'shots'), { recursive: true, force: true })
  const { runs, problems } = collect(places, out)
  for (const r of runs) if (r.dir && !stats.validate(r.data).errors.length) { const p = pictures(r, out); problems.push(...p.problems); Object.assign(r.extra, { shots: p.shots, glass: p.glass }) }
  const input = runs.map(({ data, extra, name }) => ({ data, extra, name })), summary = stats.analyse(input)
  summary.problems.unshift(...problems); summary.made = new Date().toISOString()
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify(summary)); fs.writeFileSync(path.join(out, 'summary.csv'), stats.toCsv(summary))
  const all = { made: summary.made, runs: input, problems }
  fs.writeFileSync(path.join(out, 'runs.json'), JSON.stringify(all)); fs.writeFileSync(path.join(out, 'index.html'), page(all))
  return summary
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  const args = process.argv.slice(2), take = (n) => { const i = args.indexOf(n); return i < 0 ? null : args.splice(i, 2)[1] }
  const only = take('--page'), out = take('--out') ?? 'lab/results/report'
  if (only) { fs.mkdirSync(path.dirname(path.resolve(only)), { recursive: true }); fs.writeFileSync(only, page(null)); console.log(`Wrote ${only}`); process.exit(0) }
  if (!args.length || args.some((a) => a.startsWith('--'))) { console.error('node lab/engine/run.mjs <results folder or files> [--out folder]\nnode lab/engine/run.mjs --page <file.html>'); process.exit(1) }
  const s = report(args, out)
  for (const p of s.problems) console.log(`${p.level === 'error' ? 'WRONG' : 'note '} ${p.run}: ${p.text}`)
  for (const p of s.places) console.log(`${p.label}: ${Object.entries(p.apps).map(([a, x]) => `${stats.NAMES[a]} (${x.mode}, ${x.runs.length} runs)`).join(', ')}, ${Object.keys(p.tests).length} tests`)
  if (!s.places.length) { console.error('No usable results found.'); process.exitCode = 1 }
  console.log(`Report: ${path.join(path.resolve(out), 'index.html')}`)
}
