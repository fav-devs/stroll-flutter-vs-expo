// The collector: serves the test files, tells apps what to run, takes pictures, keeps the results.
//   node lab/collector/server.mjs [--port 8790] [--out lab/results] [--auto] [--only ids,groups] [--skip ids]
//     [--shots none|simctl|cmd] [--phone <udid>] [--pid-of <name part>] [--static name=folder ...] [--resume]
// --resume: an app that is opened again before it was done goes on after the test it hung or crashed in.
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync } from 'node:zlib'
import { execFile } from 'node:child_process'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { tests, groups } from '../catalogue.mjs'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const FILES = path.join(HERE, 'files')
const MB = 1 << 20
const LIMIT = { json: 64 << 10, results: 40 * MB, upload: 32 * MB, picture: 40 * MB, socket: MB }
const APP = /^[a-z][a-z0-9-]{0,31}$/, RUN = /^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/, PHASE = /^[a-z0-9][a-z0-9-]{0,31}(@[a-z][a-z0-9-]{0,31})?$/i
const ids = new Set(tests.map((t) => t.id))
/** `glass.move@swiftui` is an extra entry of glass.move. → [id, variant or ''], or null if it is neither. */
const split = (test) => { const m = /^([a-z]+\.[a-z-]+)(?:@([a-z][a-z0-9-]{0,31}))?$/.exec(typeof test === 'string' ? test : ''); return m && ids.has(m[1]) ? [m[1], m[2] ?? ''] : null }
const TYPES = {
  html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', mjs: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8',
  json: 'application/json', map: 'application/json', wasm: 'application/wasm', txt: 'text/plain; charset=utf-8', csv: 'text/csv; charset=utf-8',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', avif: 'image/avif', heic: 'image/heic', gif: 'image/gif', svg: 'image/svg+xml',
  ico: 'image/x-icon', mp4: 'video/mp4', ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
class Refused extends Error { constructor(code, text) { super(text); this.code = code } }
const need = (ok, text, code = 400) => { if (!ok) throw new Refused(code, text) }

/** n records with every ordinary type in them, the same on every call. 20,000 are about 5 MB. */
export function records(n) {
  let seed = 1
  const next = () => (seed = (seed * 48271) % 2147483647)
  const word = () => 'w' + (next() % 5000)
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, name: `${word()} ${word()}`, email: `${word()}@example.com`, active: next() % 2 === 0, score: (next() % 10000) / 100, age: 18 + (next() % 60),
    created: new Date(1.7e12 + (next() % 1e9)).toISOString(), tags: [word(), word(), word()],
    place: { city: word(), lat: (next() % 18000) / 100 - 90, lng: (next() % 36000) / 100 - 180 }, note: null,
  }))
}

const PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Lab page</title>
<style>:root{color-scheme:light dark}body{font:17px/1.5 system-ui;margin:24px}h1{color:#5B3DF5}img{width:100%;border-radius:16px}button{font:inherit;padding:10px 18px;border-radius:12px;border:0;background:#5B3DF5;color:#fff}</style>
<h1>A page from the collector</h1><p>If you can read this, the web view works.</p><img src="/img/sample.jpg" alt="A purple card with a green triangle"><p><button onclick="this.textContent='Pressed '+(++n)">Press me</button><script>let n=0</script></p>
<p><a href="#end">A link inside the page</a></p><div style="height:900px;background:linear-gradient(#5B3DF522,#1B8CF822);border-radius:16px"></div><p id="end">The end of the page.</p></html>`

/** Sums processor seconds and memory of every process whose program path contains `name`. */
export async function processUse(name, wait = 250) {
  const mac = process.platform === 'darwin'
  const text = await new Promise((done) => execFile('ps', mac ? ['-axo', 'pid=,rss=,time=,comm='] : ['-eo', 'pid=,rss=,time=,args='], { maxBuffer: 16 * MB, timeout: wait }, (e, out) => done(e ? '' : out)))
  let cpu_s = 0, rss = 0, procs = 0
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+([\d:.-]+)\s+(.*)$/)
    if (!m || +m[1] === process.pid) continue
    const program = mac ? m[4] : m[4].split(/ --?\w/)[0]
    if (!program.includes(name)) continue
    procs++; rss += +m[2]; cpu_s += cpuSeconds(m[1], m[3])
  }
  return procs ? { cpu_s: +cpu_s.toFixed(3), rss_mb: +(rss / 1024).toFixed(1), procs } : null
}
function cpuSeconds(pid, time) {
  try { // Linux: ps rounds to whole seconds, /proc counts in hundredths
    const f = fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\) /, '').split(' ')
    return (+f[11] + +f[12]) / 100
  } catch { /* macOS, or the process has just ended */ }
  const [days, rest] = time.includes('-') ? time.split('-') : [0, time]
  return days * 86400 + rest.split(':').reduce((s, p) => s * 60 + +p, 0)
}

export const lanAddresses = () => Object.values(os.networkInterfaces()).flat().filter((a) => a.family === 'IPv4' && !a.internal).map((a) => a.address)
export const machineName = () => `${os.cpus()[0]?.model?.trim() || os.arch()} × ${os.cpus().length}, ${os.platform()}`

export async function start(options = {}) {
  const o = { port: 8790, host: '0.0.0.0', out: 'lab/results', auto: false, only: [], skip: [], resume: false, shots: 'none', phone: 'booted', static: {}, quiet: false, about: null, use: null, pidOf: null, ...options }
  const plan = { auto: o.auto, only: o.only, skip: o.skip, relaunch: false }
  for (const x of [...plan.only, ...plan.skip]) if (!ids.has(x) && !groups[x]) throw new Error(`"${x}" is neither a test nor a group in catalogue.mjs`)
  const out = path.resolve(o.out)
  const say = (...a) => { if (!o.quiet) console.log(...a) }
  const state = new Map() // app -> what we know about it
  const known = (app) => { if (!state.has(app)) { need(state.size < 50, 'too many apps', 429); state.set(app, { app, hellos: 0, run: null, last_hello: null, launch: null, start_ms: null, tests: 0, done: false, planned: false, results: new Set(), hung: [], marked: null, before: 0 }) } return state.get(app) }
  const wanted = () => tests.filter((t) => t.kind !== 'hand' && t.by !== 'runner' && (!plan.only.length || plan.only.includes(t.id) || plan.only.includes(t.group)) && !plan.skip.includes(t.id) && !plan.skip.includes(t.group)).map((t) => t.id)
  function again(s) {
    if (s.done || !s.planned) { s.results.clear(); s.hung = [] } else {
      // Blame the test that had started. Without one, only blame the next in line if this start brought nothing at all.
      const id = s.marked && !s.results.has(s.marked) ? s.marked : s.results.size > s.before ? null : wanted().find((id) => !s.results.has(id) && !s.hung.includes(id))
      if (id && !s.hung.includes(id)) { s.hung.push(id); if (o.resume) say(`${s.app} hung or crashed in ${id}. It goes on after it.`) }
    }
    s.marked = null; s.planned = false; s.before = s.results.size
  }
  const waiting = [], open = new Map(), pollers = []
  let aborted = 0, shotNumber = 0, lane = Promise.resolve()
  const about = o.about ?? (o.shots === 'simctl' ? { machine: machineName() } : null) // only when the app runs on this computer

  const folder = (app, run) => {
    need(APP.test(app ?? ''), 'bad app name'); need(RUN.test(run ?? ''), 'bad run name')
    const dir = path.join(out, app, run); fs.mkdirSync(dir, { recursive: true })
    if (about && !fs.existsSync(path.join(dir, 'host.json'))) fs.writeFileSync(path.join(dir, 'host.json'), JSON.stringify({ ...about, load: +os.loadavg()[0].toFixed(2) }))
    return dir
  }
  const save = (file, data) => { const part = `${file}.${process.pid}.part`; fs.writeFileSync(part, data); fs.renameSync(part, file) }
  const append = (file, object) => fs.appendFileSync(file, JSON.stringify(object) + '\n')

  const read = (req, limit) => new Promise((done, fail) => {
    if (+req.headers['content-length'] > limit) { req.resume(); return fail(new Refused(413, `more than ${limit} bytes`)) }
    const parts = []; let size = 0
    req.on('data', (d) => { size += d.length; if (size > limit) { parts.length = 0; fail(new Refused(413, `more than ${limit} bytes`)) } else parts.push(d) })
    req.on('end', () => done(Buffer.concat(parts))); req.on('error', fail); req.on('aborted', () => fail(new Refused(400, 'cut off')))
  })
  const json = async (req, limit = LIMIT.json) => {
    const text = (await read(req, limit)).toString('utf8')
    let body; try { body = JSON.parse(text) } catch { throw new Refused(400, 'not JSON') }
    need(body && typeof body === 'object' && !Array.isArray(body), 'not a JSON object')
    return body
  }
  const answer = (res, code, body, headers = {}) => {
    const data = Buffer.isBuffer(body) || typeof body === 'string' ? body : JSON.stringify(body)
    res.writeHead(code, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(data), ...headers }); res.end(data)
  }
  const local = (req) => need(/^(::1|(::ffff:)?127\.)/.test(req.socket.remoteAddress ?? ''), 'only from this computer', 403)

  const zipped = new Map()
  const file = (req, res, name, cache) => {
    let stat; try { stat = fs.statSync(name) } catch { throw new Refused(404, 'no such file') }
    need(stat.isFile(), 'no such file', 404)
    const type = TYPES[path.extname(name).slice(1).toLowerCase()] ?? 'application/octet-stream'
    const headers = { 'Content-Type': type, 'Cache-Control': cache, 'Accept-Ranges': 'bytes' }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '')
    if (range && (range[1] || range[2])) {
      const from = range[1] ? +range[1] : Math.max(0, stat.size - +range[2]), to = range[1] && range[2] ? Math.min(+range[2], stat.size - 1) : stat.size - 1
      if (from > to) return answer(res, 416, '', { 'Content-Range': `bytes */${stat.size}` })
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${from}-${to}/${stat.size}`, 'Content-Length': to - from + 1 })
      return req.method === 'HEAD' ? res.end() : fs.createReadStream(name, { start: from, end: to }).on('error', () => res.destroy()).pipe(res)
    }
    if (/^text|javascript|json|wasm|svg|ttf|otf/.test(type) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '') && stat.size > 1024) {
      const key = `${name}:${stat.mtimeMs}:${stat.size}`
      if (!zipped.has(key)) { if (zipped.size > 300) zipped.clear(); zipped.set(key, gzipSync(fs.readFileSync(name))) }
      const data = zipped.get(key)
      res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': data.length })
      return res.end(req.method === 'HEAD' ? undefined : data)
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size })
    return req.method === 'HEAD' ? res.end() : fs.createReadStream(name).on('error', () => res.destroy()).pipe(res)
  }

  // ── Pictures ──
  const simctl = (target) => new Promise((done, fail) => execFile('xcrun', ['simctl', 'io', o.phone, 'screenshot', '--type=png', '--mask=ignored', target], { timeout: 4500 }, (e, _, err) => (e ? fail(new Error(String(err || e.message).trim())) : done())))
  const hand = () => { while (waiting.length && pollers.length) { const job = waiting.shift(); pollers.shift()(job) } }
  function shoot(job, target) {
    if (o.shots === 'none') return Promise.resolve({ ok: false, reason: 'the collector takes no pictures (--shots none)' })
    if (o.shots === 'simctl') { const mine = lane.then(() => simctl(target)).then(() => ({ ok: true }), (e) => ({ ok: false, reason: e.message })); lane = mine; return mine }
    return new Promise((done) => {
      const id = ++shotNumber
      const timer = setTimeout(() => { open.delete(id); const i = waiting.findIndex((w) => w.id === id); if (i >= 0) waiting.splice(i, 1); done({ ok: false, reason: 'no picture came within 4.5 s' }) }, 4500)
      open.set(id, (png, cropped) => { clearTimeout(timer); open.delete(id); save(target, png); done({ ok: true, cropped }) })
      waiting.push({ id, ...job }); hand()
    })
  }

  // ── Calls ──
  const calls = {
    'POST /hello': async (req, res) => {
      const at = performance.now(), b = await json(req); const dir = folder(b.app, b.run), s = known(b.app); again(s)
      Object.assign(s, { run: b.run, last_hello: new Date().toISOString(), hellos: s.hellos + 1, done: false, tests: 0 })
      s.start_ms = s.launch === null ? null : +(at - s.launch).toFixed(1); s.launch = null
      append(path.join(dir, 'log.jsonl'), { t: Date.now(), hello: true, start_ms: s.start_ms })
      say(`hello from ${b.app} (${b.run})${s.start_ms === null ? '' : `, ${s.start_ms} ms after launch`}`)
      answer(res, 200, { ok: true, start_ms: s.start_ms })
    },
    'GET /plan': async (req, res, url) => { const app = url.searchParams.get('app'); need(APP.test(app ?? ''), 'bad app name'); const s = known(app); s.planned = plan.auto; answer(res, 200, o.resume ? { ...plan, skip: [...new Set([...plan.skip, ...s.results, ...s.hung])] } : plan) },
    'POST /plan': async (req, res) => {
      local(req); const b = await json(req); const list = (v, name) => { need(Array.isArray(v) && v.every((x) => ids.has(x) || groups[x]), `${name}: unknown test or group`); return v }
      if ('only' in b) plan.only = list(b.only, 'only'); if ('skip' in b) plan.skip = list(b.skip, 'skip')
      if ('auto' in b) plan.auto = !!b.auto; if ('relaunch' in b) plan.relaunch = !!b.relaunch
      answer(res, 200, plan)
    },
    'POST /launch': async (req, res) => { local(req); const b = await json(req); need(APP.test(b.app ?? ''), 'bad app name'); known(b.app).launch = performance.now(); answer(res, 200, { ok: true }) },
    'GET /status': async (req, res) => { local(req); answer(res, 200, { plan, apps: Object.fromEntries([...state].map(([a, s]) => [a, { ...s, results: [...s.results] }])) }) },
    'GET /use': async (req, res) => { local(req); answer(res, 200, (await use(url0(req).searchParams.get('app'), 5000)) ?? {}) },
    'POST /runner': async (req, res) => {
      local(req); const b = await json(req); need(APP.test(b.app ?? ''), 'bad app name'); const t = b.test
      need(tests.find((x) => x.id === t?.id)?.by === 'runner', 'not a test the runner measures')
      const run = b.run ?? known(b.app).run; need(run, 'this app has not said hello yet', 409)
      const name = path.join(folder(b.app, run), 'runner.json')
      let list = []; try { list = JSON.parse(fs.readFileSync(name, 'utf8')) } catch { /* the first one */ }
      save(name, JSON.stringify([...list.filter((x) => x.id !== t.id), t], null, 1)); answer(res, 200, { ok: true })
    },
    'POST /shot': async (req, res) => {
      const b = await json(req), which = split(b.test); need(which, 'unknown test'); b.test = which[0]; if (which[1] && !String(b.phase).includes('@')) b.phase += '@' + which[1]
      need(PHASE.test(b.phase ?? ''), 'bad phase')
      const rect = Array.isArray(b.rect) && b.rect.length === 4 && b.rect.every(Number.isFinite) ? b.rect : null, dpr = Number.isFinite(b.dpr) ? b.dpr : null
      const dir = path.join(folder(b.app, b.run), 'shots'); fs.mkdirSync(dir, { recursive: true })
      const name = path.join(dir, `${b.test}.${b.phase}`), job = { app: b.app, run: b.run, test: b.test, phase: b.phase, rect, dpr }
      const r = await shoot(job, name + '.png')
      if (r.ok) save(name + '.json', JSON.stringify({ rect, dpr, cropped: !!r.cropped, at: new Date().toISOString() }))
      else if (o.shots !== 'none') { say(`no picture of ${b.app} ${b.test} ${b.phase}: ${r.reason}`); append(path.join(dir, '..', 'log.jsonl'), { t: Date.now(), shot_failed: `${b.test}.${b.phase}`, reason: r.reason }) }
      answer(res, 200, { ok: r.ok, ...(r.reason && { reason: r.reason }) })
    },
    // For a script of your own that takes the pictures (--shots cmd): ask for the next one, send it back as a PNG.
    'GET /shots/next': async (req, res) => {
      local(req); need(o.shots === 'cmd', 'start the collector with --shots cmd', 409)
      const job = await new Promise((done) => {
        const end = (j) => { clearTimeout(t); res.off('close', gone); const i = pollers.indexOf(end); if (i >= 0) pollers.splice(i, 1); done(j) }, gone = () => end(null)
        const t = setTimeout(gone, 20000); res.on('close', gone); pollers.push(end); hand()
      })
      if (job) answer(res, 200, job); else { res.writeHead(204); res.end() }
    },
    'POST /shots/done': async (req, res, url) => {
      local(req); const png = await read(req, LIMIT.picture)
      need(png.length > 8 && png.readUInt32BE(0) === 0x89504e47, 'not a PNG'); const finish = open.get(+url.searchParams.get('id')); need(finish, 'nobody waits for this picture any more', 410)
      finish(png, url.searchParams.get('cropped') === '1'); answer(res, 200, { ok: true })
    },
    'POST /mark': async (req, res) => {
      const b = await json(req); need(split(b.test), 'unknown test'); need(b.what === 'start' || b.what === 'end', 'what is start or end')
      if (b.what === 'start' && ids.has(b.test)) known(b.app).marked = b.test // a variant is never what --resume skips
      const dir = folder(b.app, b.run), t = +performance.now().toFixed(1)
      const u = await use(b.app).catch(() => null); append(path.join(dir, 'marks.jsonl'), { test: b.test, what: b.what, t, ...u }); answer(res, 200, { ok: true })
    },
    'POST /results': async (req, res) => {
      const b = await json(req, LIMIT.results); const dir = folder(b.app, b.run); need(Array.isArray(b.tests) && b.tests.length <= 1000, 'no tests in it')
      save(path.join(dir, 'run.json'), JSON.stringify(b)); const s = known(b.app)
      const last = b.tests.at(-1); if (last && b.tests.length !== s.tests) say(`${b.app}: ${last.id} ${last.status} (${b.tests.length})`)
      for (const t of b.tests) if (ids.has(t?.id)) s.results.add(t.id)
      Object.assign(s, { run: b.run, tests: b.tests.length, done: b.done === true }); if (s.done) say(`${b.app} is done: ${path.join(dir, 'run.json')}`)
      answer(res, 200, { ok: true, tests: b.tests.length })
    },
    'POST /log': async (req, res) => {
      const b = await json(req); need(APP.test(b.app ?? ''), 'bad app name'); const text = String(b.text ?? '').slice(0, 8000)
      const dir = path.join(out, b.app); fs.mkdirSync(dir, { recursive: true }); append(path.join(dir, 'log.jsonl'), { t: Date.now(), text }); say(`${b.app} says: ${text.slice(0, 300)}`); answer(res, 200, { ok: true })
    },
    'GET /page': async (req, res) => answer(res, 200, PAGE, { 'Content-Type': TYPES.html }),
    'GET /net/json': async (req, res, url) => {
      const n = +(url.searchParams.get('n') ?? 1); need(Number.isInteger(n) && n >= 0 && n <= 50000, 'n is 0 to 50000')
      if (!answers.has(n)) { if (answers.size > 20) answers.clear(); answers.set(n, Buffer.from(JSON.stringify({ n, items: records(n) }))) }
      answer(res, 200, answers.get(n))
    },
    'GET /net/delay': async (req, res, url) => {
      const ms = +(url.searchParams.get('ms') ?? 1000); need(ms >= 0 && ms <= 60000, 'ms is 0 to 60000')
      const timer = setTimeout(() => answer(res, 200, { waited: ms }), ms)
      res.on('close', () => { if (!res.writableEnded) { clearTimeout(timer); aborted++ } })
    },
    'GET /net/aborted': async (req, res) => answer(res, 200, { count: aborted }),
    'GET /net/status': async (req, res, url) => { const code = +url.searchParams.get('code'); need(Number.isInteger(code) && code >= 200 && code <= 599, 'code is 200 to 599'); if (code === 204 || code === 304) { res.writeHead(code); return res.end() } answer(res, code, { code }) },
    'GET /net/broken': async (req, res) => answer(res, 200, '{"n": 3, "items": [{"id": 1, "name": "cut o'),
    'POST /net/upload': async (req, res) => {
      if (+req.headers['content-length'] > LIMIT.upload) { req.resume(); throw new Refused(413, 'too big') }
      let bytes = 0; const sum = createHash('sha256')
      await new Promise((done, fail) => { req.on('data', (d) => { bytes += d.length; if (bytes > LIMIT.upload) return fail(new Refused(413, 'too big')); sum.update(d) }); req.on('end', done); req.on('error', fail); req.on('aborted', () => fail(new Refused(400, 'cut off'))) })
      answer(res, 200, { bytes, sha256: sum.digest('hex') })
    },
    'GET /net/stream': async (req, res) => {
      // One line per part, padded to 1 KB: Apple's loader holds back the first 512 bytes of an answer.
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no', 'X-Content-Type-Options': 'nosniff' })
      for (let part = 1; part <= 20 && !res.destroyed; part++) { res.write(JSON.stringify({ part, of: 20, pad: 'x'.repeat(990) }) + '\n'); if (part < 20) await sleep(50) }
      res.end()
    },
  }
  const answers = new Map()
  const url0 = (req) => new URL(req.url, 'http://lab')
  const use = async (app, wait) => (o.use ? o.use(app) : o.pidOf ? processUse(typeof o.pidOf === 'string' ? o.pidOf : o.pidOf[app] ?? o.pidOf[''] ?? '\0', wait) : null)

  const picture = (req, res, name) => {
    const thumb = /^thumb\/(\d{1,6})\.jpg$/.exec(name), sample = /^(?:sample\.|formats?[./](?:\w+\.)?)(\w+)$/.exec(name)
    if (thumb) return file(req, res, path.join(FILES, 'thumb', `${thumb[1] % 100}.jpg`), 'public, max-age=3600')
    if (sample) { const e = sample[1] === 'jpeg' ? 'jpg' : sample[1]; need(['jpg', 'png', 'webp', 'avif', 'heic', 'gif', 'svg'].includes(e), 'no such file', 404); return file(req, res, path.join(FILES, 'sample.' + e), 'public, max-age=3600') }
    need(['big.jpg', 'rings.png', 'ramp.png', 'p3.png', 'clip.mp4'].includes(name), 'no such file', 404)
    return file(req, res, path.join(FILES, name), 'public, max-age=3600')
  }
  const site = (req, res, name, rest) => {
    const root = o.static[name]; need(root, `nothing is served as ${name}`, 404)
    const base = path.resolve(root), target = path.resolve(base, '.' + path.posix.normalize('/' + rest))
    need(target === base || target.startsWith(base + path.sep), 'no such file', 404)
    let real; try { real = fs.realpathSync(target) } catch { real = null }
    if (real) need(real === fs.realpathSync(base) || real.startsWith(fs.realpathSync(base) + path.sep), 'no such file', 404)
    if (real && fs.statSync(real).isDirectory()) real = path.join(real, 'index.html')
    if (!real || !fs.existsSync(real)) { need(!path.extname(rest), 'no such file', 404); real = path.join(base, 'index.html') }
    return file(req, res, real, 'no-cache')
  }

  const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Timing-Allow-Origin', '*'); res.setHeader('Access-Control-Expose-Headers', '*'); res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin')
    try {
      if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, HEAD', 'Access-Control-Allow-Headers': req.headers['access-control-request-headers'] ?? '*', 'Access-Control-Allow-Private-Network': 'true', 'Access-Control-Max-Age': '600' }); return res.end() }
      const url = url0(req); let name; try { name = decodeURIComponent(url.pathname) } catch { throw new Refused(400, 'bad address') }
      need(!name.includes('\0'), 'bad address')
      const call = calls[`${req.method === 'HEAD' ? 'GET' : req.method} ${name}`]
      if (call) return await call(req, res, url)
      need(req.method === 'GET' || req.method === 'HEAD', 'no such call', 404)
      if (name.startsWith('/img/')) return picture(req, res, name.slice(5))
      const app = /^\/app\/([a-z0-9-]+)(\/.*)?$/.exec(name)
      if (app) { if (!app[2]) { res.writeHead(302, { Location: `/app/${app[1]}/${url.search}` }); return res.end() } return site(req, res, app[1], app[2]) }
      if (name === '/') return answer(res, 200, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lab collector</title><body style="font:17px system-ui;margin:24px"><h1>The collector runs</h1><p>Type this address into the lab app.</p>${Object.keys(o.static).map((n) => `<p><a href="/app/${n}/">${n}</a></p>`).join('')}`, { 'Content-Type': TYPES.html })
      throw new Refused(404, 'no such page')
    } catch (e) {
      if (!(e instanceof Refused)) console.error(req.method, req.url, e)
      if (res.headersSent) return res.destroy()
      answer(res, e.code >= 400 ? e.code : 500, { error: e instanceof Refused ? e.message : 'the collector failed' }, e.code === 413 ? { Connection: 'close' } : {})
    }
  })
  server.keepAliveTimeout = 60000

  // ── WebSocket echo ──
  const sockets = new Set()
  server.on('upgrade', (req, socket) => {
    const key = req.headers['sec-websocket-key']
    if (url0(req).pathname !== '/net/ws' || !key) return socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n')
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${createHash('sha1').update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`)
    socket.setNoDelay(true); sockets.add(socket); socket.on('close', () => sockets.delete(socket)); socket.on('error', () => socket.destroy())
    const send = (op, data) => {
      const n = data.length, head = n < 126 ? Buffer.from([0x80 | op, n]) : n < 65536 ? Buffer.from([0x80 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10)
      if (n >= 65536) { head[0] = 0x80 | op; head[1] = 127; head.writeBigUInt64BE(BigInt(n), 2) }
      socket.write(Buffer.concat([head, data]))
    }
    const quit = (code) => { const b = Buffer.alloc(2); b.writeUInt16BE(code); send(8, b); socket.end() }
    let buf = Buffer.alloc(0), kind = 0, parts = [], total = 0
    socket.on('data', (d) => {
      buf = Buffer.concat([buf, d])
      while (buf.length >= 2) {
        const last = buf[0] & 0x80, op = buf[0] & 15; let n = buf[1] & 127, at = 2
        if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); at = 4 } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); at = 10 }
        if (!(buf[1] & 0x80)) return quit(1002)
        if (n > LIMIT.socket || total + n > LIMIT.socket) return quit(1009)
        if (buf.length < at + 4 + n) return
        const mask = buf.subarray(at, at + 4), data = Buffer.from(buf.subarray(at + 4, at + 4 + n)); for (let i = 0; i < n; i++) data[i] ^= mask[i & 3]
        buf = buf.subarray(at + 4 + n)
        if (op === 8) { send(8, data); return socket.end() }
        if (op === 9) { send(10, data); continue }
        if (op === 10) continue
        if (op) kind = op
        parts.push(data); total += n
        if (last) { send(kind, Buffer.concat(parts)); parts = []; total = 0 }
      }
    })
  })

  await new Promise((done, fail) => { server.once('error', fail); server.listen(o.port, o.host, done) })
  const port = server.address().port
  return {
    port, out, plan, state, wanted, url: `http://127.0.0.1:${port}`,
    close: () => new Promise((done) => { for (const p of [...pollers]) p(null); for (const s of sockets) s.destroy(); server.close(done); server.closeAllConnections() }),
  }
}

function options(argv) {
  const o = { static: {} }, list = (v) => v.split(',').map((s) => s.trim()).filter(Boolean)
  for (let i = 0; i < argv.length; i++) {
    const name = argv[i], value = () => { const v = argv[++i]; if (v === undefined || v.startsWith('--')) throw new Error(`${name} needs a value`); return v }
    if (name === '--auto') o.auto = true
    else if (name === '--resume') o.resume = true
    else if (name === '--port') { o.port = +value(); if (!(o.port >= 0 && o.port < 65536)) throw new Error('--port needs a number') }
    else if (name === '--only') o.only = list(value())
    else if (name === '--skip') o.skip = list(value())
    else if (name === '--out') o.out = value()
    else if (name === '--phone') o.phone = value()
    else if (name === '--pid-of') { const v = value(), m = /^([a-z][a-z0-9-]*)=(.+)$/.exec(v); o.pidOf = { ...o.pidOf, ...(m ? { [m[1]]: m[2] } : { '': v }) } }
    else if (name === '--shots') { o.shots = value(); if (!['none', 'simctl', 'cmd'].includes(o.shots)) throw new Error('--shots is none, simctl or cmd') }
    else if (name === '--static') {
      do { const m = /^([a-z0-9-]+)=(.+)$/.exec(argv[++i] ?? ''); if (!m) throw new Error('--static needs name=folder'); if (!fs.existsSync(m[2])) throw new Error(`no folder ${m[2]}`); o.static[m[1]] = m[2] } while (argv[i + 1] && !argv[i + 1].startsWith('--'))
    } else throw new Error(`I don't know ${name}`)
  }
  return o
}

if (process.argv[1] && import.meta.url === pathToFileURL(fs.realpathSync(process.argv[1])).href) {
  try {
    const c = await start(options(process.argv.slice(2)))
    console.log(`The collector runs. Results go to ${c.out}`)
    console.log(`  On this computer or a simulator:  ${c.url}`)
    for (const a of lanAddresses()) console.log(`  Type this into the app on a phone: http://${a}:${c.port}`)
    console.log('For a home network only: anyone on the same network can reach it. Stop it with Ctrl+C when you are finished.')
    process.on('SIGINT', () => c.close().then(() => process.exit(0))); process.on('SIGTERM', () => c.close().then(() => process.exit(0)))
  } catch (e) { console.error(e.code === 'EADDRINUSE' ? 'That port is taken. Try another one with --port.' : e.message); process.exit(1) }
}
