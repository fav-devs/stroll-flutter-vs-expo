// Runs web builds in Chromium, one after the other, never two at once.
//   node lab/collector/web.cjs flutter=lab/flutter/build/web expo=http://127.0.0.1:8081
//     [--only ids,groups] [--skip ids] [--out lab/results] [--timeout 1800] [--stall 120] [--starts 5] [--port 0]
// If nothing new comes for --stall seconds, the app is opened again and goes on after the test it hung in.
// Needs playwright with Chromium. Ends with code 1 if an app did not finish or a test has no result.
const { chromium } = require('playwright')
const fs = require('node:fs'), os = require('node:os'), path = require('node:path')
const { pathToFileURL } = require('node:url')

const ARGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required']
const VIEW = { viewport: { width: 402, height: 874 }, deviceScaleFactor: 2, permissions: ['camera', 'clipboard-read', 'clipboard-write'] }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function read(argv) {
  const o = { apps: {}, only: [], skip: [], out: 'lab/results', timeout: 1800, stall: 120, starts: 5, port: 0 }, list = (v) => v.split(',').filter(Boolean)
  for (let i = 0; i < argv.length; i++) {
    const app = /^([a-z][a-z0-9-]*)=(.+)$/.exec(argv[i]); if (app) { o.apps[app[1]] = app[2]; continue }
    const name = argv[i].slice(2), v = argv[++i]; if (!argv[i - 1].startsWith('--') || !(name in o) || name === 'apps' || v === undefined) throw new Error(`I don't know ${argv[i - 1]}`)
    o[name] = Array.isArray(o[name]) ? list(v) : typeof o[name] === 'number' ? +v : v
  }
  if (!Object.keys(o.apps).length) throw new Error('Which app? For example: flutter=lab/flutter/build/web')
  return o
}

/** Two runs at once would spoil each other's numbers, so a second one waits here. */
async function lock() {
  const file = path.join(os.tmpdir(), 'lab-web.lock'); let told = false
  for (;;) {
    try { fs.writeFileSync(file, String(process.pid), { flag: 'wx' }); process.on('exit', () => fs.rmSync(file, { force: true })); return } catch (e) { if (e.code !== 'EEXIST') throw e }
    const pid = +fs.readFileSync(file, 'utf8'); let alive = true; try { process.kill(pid, 0) } catch (e) { alive = e.code === 'EPERM' }
    if (!alive) { fs.rmSync(file, { force: true }); continue }
    if (!told) { told = true; console.log(`Another run (process ${pid}) is measuring. Waiting for it to end.`) }
    await sleep(2000)
  }
}

async function main() {
  const o = read(process.argv.slice(2)); await lock()
  const { start, machineName } = await import(pathToFileURL(path.join(__dirname, 'server.mjs')).href)
  const browser = await chromium.launch({ args: ARGS }), cdp = await browser.newBrowserCDPSession()
  const probe = await browser.newPage(); const gpu = await probe.evaluate(() => { const g = document.createElement('canvas').getContext('webgl'), x = g?.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'none' }); await probe.close()

  /** Processor seconds and memory of the page and of the process that draws. */
  const use = async () => {
    const { processInfo } = await cdp.send('SystemInfo.getProcessInfo'); let cpu = 0, rss = 0, procs = 0
    for (const p of processInfo) if (/renderer|gpu/i.test(p.type)) { cpu += p.cpuTime; procs++; try { rss += +/VmRSS:\s+(\d+)/.exec(fs.readFileSync(`/proc/${p.id}/status`, 'utf8'))[1] } catch { rss = NaN } }
    return { cpu_s: +cpu.toFixed(3), procs, ...(rss > 0 && { rss_mb: +(rss / 1024).toFixed(1) }) }
  }
  const folders = Object.fromEntries(Object.entries(o.apps).filter(([, v]) => !/^https?:/.test(v)))
  for (const f of Object.values(folders)) if (!fs.existsSync(path.join(f, 'index.html'))) throw new Error(`There is no index.html in ${f}`)
  const c = await start({ port: o.port, host: '127.0.0.1', out: o.out, only: o.only, skip: o.skip, shots: 'cmd', resume: true, static: folders, use, about: { machine: machineName(), gpu, browser: browser.version() } })
  const wanted = c.wanted()
  const only = [...c.plan.only]; let page = null, stop = false, bad = false

  const pictures = (async () => {
    while (!stop) {
      const r = await fetch(c.url + '/shots/next').catch(() => null); if (!r || r.status !== 200 || !page) { if (!r) await sleep(100); continue }
      const job = await r.json(), { width, height } = VIEW.viewport; let clip
      if (job.rect) { const [x, y, w, h] = job.rect, l = Math.max(0, x), t = Math.max(0, y); clip = { x: l, y: t, width: Math.min(width, x + w) - l, height: Math.min(height, y + h) - t }; if (!(clip.width > 0 && clip.height > 0)) clip = undefined }
      try { const png = await page.screenshot({ clip, timeout: 4300, caret: 'initial' }); await fetch(`${c.url}/shots/done?id=${job.id}&cropped=${clip ? 1 : 0}`, { method: 'POST', body: png }) } catch (e) { console.error(`  no picture of ${job.test} ${job.phase}: ${String(e.message).split('\n')[0]}`) }
    }
  })()

  for (const app of Object.keys(o.apps)) {
    const base = folders[app] ? `${c.url}/app/${app}/` : o.apps[app], address = `${base}${base.includes('?') ? '&' : '?'}server=${encodeURIComponent(c.url)}`
    console.log(`\n${app}: ${address}`); const errors = [], s = () => c.state.get(app)
    const until = async (test, ms) => { const end = Date.now() + ms; while (Date.now() < end) { if (test()) return true; if (page?.isClosed()) return false; await sleep(50) } return false }
    const openPage = async (context) => { page = await context.newPage(); page.on('pageerror', (e) => errors.push(`error: ${e.message}`)); page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`)); page.on('crash', () => { errors.push('the page crashed'); page.close().catch(() => {}) }); return page }

    // Cold starts, each in a fresh profile with an empty cache, before anything is measured.
    const starts = [], empty = []; let bytes = 0, menu = null; Object.assign(c.plan, { auto: false, relaunch: false, only })
    for (let i = 0; i < o.starts; i++) {
      const context = await browser.newContext(VIEW), before = s()?.hellos ?? 0; await openPage(context)
      if (!i) { const net = await context.newCDPSession(page); await net.send('Network.enable'); net.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength)) }
      await fetch(c.url + '/launch', { method: 'POST', body: JSON.stringify({ app }) }); await page.goto(address, { waitUntil: 'commit' }).catch((e) => errors.push(e.message))
      if (!(await until(() => (s()?.hellos ?? 0) > before, 60000))) { errors.push('no /hello within 60 s of opening the page'); await context.close(); break }
      starts.push(s().start_ms); empty.push(s().run); if (i === 0) { await sleep(3000); menu = (await use()).rss_mb }
      await context.close()
    }

    // The tests themselves
    Object.assign(c.plan, { auto: true }); const context = await browser.newContext(VIEW), limit = Date.now() + o.timeout * 1000, results = new Map()
    const fetchResults = (r) => { try { for (const t of JSON.parse(fs.readFileSync(path.join(c.out, app, r, 'run.json'), 'utf8')).tests) if (t.status !== 'skip' || !results.has(t.id)) results.set(t.id, t) } catch { /* it saved nothing */ } }
    let run = null, done = false
    for (let round = 0; round < 20 && !done && (starts.length || !o.starts) && Date.now() < limit; round++) {
      const hellos = s()?.hellos ?? 0; if (page && !page.isClosed()) await page.close(); await openPage(context); await page.goto(address, { waitUntil: 'commit' }).catch((e) => errors.push(e.message))
      if (!(await until(() => (s()?.hellos ?? 0) > hellos, 60000))) { errors.push('no /hello within 60 s of opening the page'); break }
      const now = s().run; run ??= now; let count = 0, since = Date.now()
      await until(() => { if (s().tests !== count) { count = s().tests; since = Date.now() } return s().done || Date.now() > limit || Date.now() - since > o.stall * 1000 }, o.timeout * 1000)
      done = s().done; fetchResults(now); if (!done && Date.now() < limit) console.log(`  Nothing new from ${app}. Opening it again.`)
    }
    const hung = [...(s()?.hung ?? [])]
    const dir = run && path.join(c.out, app, run)
    if (run) {
      const end = page.isClosed() ? null : (await use()).rss_mb
      const add = (id, body) => fetch(c.url + '/runner', { method: 'POST', body: JSON.stringify({ app, run, test: { id, status: 'pass', how: 'none', reason: '', ...body } }) })
      if (starts.length && !starts.includes(null)) await add('life.start', { samples: { ms: starts }, notes: 'From opening the address in a fresh profile to /hello' })
      if (bytes) await add('life.size', { metrics: { mb: +(bytes / 1048576).toFixed(3) }, notes: 'Everything downloaded up to 3 s after the first frame, zipped where a server zips' })
      if (menu && end) await add('life.memory', { metrics: { menu_mb: menu, end_mb: end }, notes: 'Page and drawing process of the browser together' })
      // Opened again with the same storage: is the saved value still there?
      if (done && wanted.includes('store.keep')) { Object.assign(c.plan, { only: ['store.keep'], relaunch: true }); const n = s().hellos; await page.reload({ waitUntil: 'commit' }).catch((e) => errors.push(e.message)); if (!(await until(() => s().hellos > n && s().done, 60000))) errors.push('store.keep: no answer after opening the app a second time'); fetchResults(s().run) }
    }
    Object.assign(c.plan, { auto: false, only, relaunch: false }); await context.close()
    for (const r of empty) { const d = path.join(c.out, app, r); if (r !== run && !fs.existsSync(path.join(d, 'run.json'))) fs.rmSync(d, { recursive: true, force: true }) }

    const missing = wanted.filter((id) => !results.has(id)), tally = {}; for (const t of results.values()) if (!t.id.includes('@')) tally[t.status] = (tally[t.status] ?? 0) + 1
    console.log(`${app}: ${done ? 'finished' : run ? 'did NOT finish' : 'did NOT start'}. ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(', ') || 'no results'}`)
    for (const t of [...results.values()].filter((t) => t.status === 'fail')) console.log(`  failed: ${t.id}: ${t.reason}`)
    if (missing.length) console.log(`  no result: ${missing.join(', ')}`)
    if (errors.length) { console.log(`  ${errors.length} errors in the page, the first ones:`); for (const e of [...new Set(errors)].slice(0, 8)) console.log(`    ${e.slice(0, 300)}`); if (dir && fs.existsSync(dir)) fs.writeFileSync(path.join(dir, 'console.txt'), errors.join('\n') + '\n') }
    if (hung.length) console.log(`  hung in: ${hung.join(', ')}`)
    if (!done || missing.length) bad = true
  }
  stop = true; await c.close(); await pictures; await browser.close(); process.exit(bad ? 1 : 0)
}
main().catch((e) => { console.error(e.message); process.exit(1) })
