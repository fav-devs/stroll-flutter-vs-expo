import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createRequire } from 'node:module'
import { report, page } from '../run.mjs'
import { syntheticRun } from './synthetic.mjs'
import { encodePng } from '../glass.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-report-')); test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))
let chromium; try { ({ chromium } = createRequire(import.meta.url)('playwright')) } catch { /* the page tests are skipped then */ }
const evil = '</script><img src=x onerror="window.hacked=1">'

test('writes every file, leaves the wrong ones out and says so', () => {
  const dir = path.join(tmp, 'in'); fs.mkdirSync(dir)
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(syntheticRun('flutter', { change: { 'motion.list': { status: 'fail', reason: evil } } }))); fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify([syntheticRun('expo', { seed: 2, speed: 2 })])); fs.writeFileSync(path.join(dir, 'c.json'), '{')
  const out = path.join(dir, 'report'), s = report([dir], out)
  assert.equal(s.places.length, 1); assert.ok(s.problems.some((p) => /not JSON/.test(p.text)))
  for (const f of ['summary.json', 'summary.csv', 'runs.json', 'index.html']) assert.ok(fs.statSync(path.join(out, f)).size > 100)
  assert.deepEqual(report([dir], out).places[0].score, s.places[0].score) // the report folder itself is not read
  assert.ok(!fs.readFileSync(path.join(out, 'index.html'), 'utf8').includes(evil))
})

test('the page says how it read odd numbers', { skip: !chromium && 'no playwright' }, async () => {
  const dir = path.join(tmp, 'odd'), fill = (n, ms) => Array(n).fill(ms), run = (app, t) => syntheticRun(app, { only: Object.keys(t), change: t }); fs.mkdirSync(dir)
  const steps = (slow) => ({ frames: { 100: fill(102, 16.7), 400: fill(102, 16.7), 1000: slow ? fill(16, 100) : fill(102, 16.7), 2500: slow ? [] : fill(102, 16.7) }, frame_source: 'ui' }), smooth = { frames: { all: fill(162, 16.7) }, frame_source: 'ui' }
  fs.writeFileSync(path.join(dir, 'a.json'), JSON.stringify(run('blood', { 'motion.canvas': steps(true), 'gpu.flip': { ...smooth, frames_js: { all: fill(54, 50) }, animated_by: 'code' }, 'gpu.mask': smooth, 'net.smooth': { frames: { all: [...fill(120, 16.7), 667] }, frame_source: 'ui' } }))); fs.writeFileSync(path.join(dir, 'b.json'), JSON.stringify(run('expo', { 'motion.canvas': steps(false), 'gpu.flip': smooth, 'gpu.mask': smooth, 'net.smooth': smooth })))
  report([dir], path.join(tmp, 'odd-report')); const browser = await chromium.launch()
  try {
    const p = await browser.newPage(); await p.goto('file://' + path.join(tmp, 'odd-report/index.html')); await p.waitForSelector('#motion'); const text = await p.textContent('main')
    for (const t of ['under 0.588 fps', 'at least 102× worse', 'no new picture in 1.7 s', 'only 16 frames in 1.6 s', 'its code thread, the slower one', 'all smooth', 'longest freeze', '39.9× the best, but not certain']) assert.ok(text.includes(t), t)
  } finally { await browser.close() }
})
test('build time and size from build.json reach the right app', () => {
  const dir = path.join(tmp, 'ci/flutter'); fs.mkdirSync(path.join(dir, 'results/flutter/x'), { recursive: true }); fs.writeFileSync(path.join(dir, 'build.json'), '{"app":"flutter","build_s":100,"size_kb":20480}'); fs.writeFileSync(path.join(dir, 'results/flutter/x/run.json'), JSON.stringify(syntheticRun('flutter')))
  const t = report([path.join(tmp, 'ci')], path.join(tmp, 'ci-report')).places[0].tests; assert.equal(t['life.build'].cells.flutter.metrics.s.value, 100); assert.equal(t['life.size'].cells.flutter.metrics.mb.value, 20)
})
test('glass of a variant is judged by its own pictures, with a borrowed backdrop if it has none', () => {
  const dir = path.join(tmp, 'var/swift/x'), shots = path.join(dir, 'shots'), w = 72, h = 84; fs.mkdirSync(shots, { recursive: true })
  const pic = (inside) => encodePng({ width: w, height: h, data: Uint8Array.from({ length: w * h * 3 }, (_, i) => { const x = Math.floor(i / 3) % w, y = Math.floor(i / 3 / w), g = x > 11 && x < 60 && y > 29 && y < 54; return g && inside !== null ? inside : x % 10 < 5 ? 0 : 255 }) }), put = (n, v) => fs.writeFileSync(path.join(shots, n + '.png'), pic(v))
  put('glass.still.none', null); put('glass.still.none@b', 20)
  put('glass.fade-out.before', 128); put('glass.fade-out.after', 128); put('glass.fade-out.before@a', 100); put('glass.fade-out.after@a', null); put('glass.fade-out.before@b', 120); put('glass.fade-out.after@b', 20)
  const run = syntheticRun('swift', { only: ['glass.still', 'glass.fade-out'] }), f = run.tests.find((t) => t.id === 'glass.fade-out'); run.tests.push({ ...f, id: 'glass.fade-out@a' }, { ...f, id: 'glass.fade-out@b' }); fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify(run))
  const s = report([path.join(tmp, 'var')], path.join(tmp, 'var-report')), t = s.places[0].tests['glass.fade-out']
  assert.equal(t.cells.swift.glass.verdict, 'kept'); assert.equal(t.variants.a.swift.glass.verdict, 'gone'); assert.equal(t.variants.b.swift.glass.verdict, 'gone'); assert.deepEqual(t.variants.a.swift.shots.map((x) => x.phase), ['before', 'after']); assert.equal(t.cells.swift.shots.length, 2); assert.equal(s.places[0].score.glass.swift.gone, 0)
  assert.ok(s.problems.some((p) => /glass.still@b but no result/.test(p.text)))
})
test('the page in a browser: alone, with files dropped, from localStorage, and without outside requests', { skip: !chromium && 'no playwright' }, async () => {
  const browser = await chromium.launch(), errors = [], outside = []
  const engine = path.resolve(import.meta.dirname, '../..'), served = http.createServer((q, r) => { const f = path.join(engine, path.normalize(q.url.split('?')[0])); if (q.url === '/alone') { r.setHeader('Content-Type', 'text/html'); return r.end(page(null)) } if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.statusCode = 404; return r.end() } r.setHeader('Content-Type', f.endsWith('.html') ? 'text/html' : 'text/javascript'); r.end(fs.readFileSync(f)) }).listen(0)
  await new Promise((r) => served.once('listening', r)); const url = `http://127.0.0.1:${served.address().port}`
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await context.newPage(); p.on('pageerror', (e) => errors.push(e.message)); p.on('request', (r) => { if (!/^(file:|data:|blob:)/.test(r.url()) && !r.url().startsWith(url)) outside.push(r.url()) })
    await p.goto('file://' + path.join(tmp, 'in/report/index.html')); await p.waitForSelector('#motion'); assert.equal(await p.evaluate(() => window.hacked), undefined); assert.match(await p.textContent('#motion'), /onerror/)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'too wide for a phone')
    await p.locator('#motion details summary').first().click(); await p.waitForSelector('#motion .chart svg polyline')
    await p.goto('file://' + path.join(tmp, 'var-report/index.html')); await p.waitForSelector('#glass'); assert.match(await p.textContent('#glass table'), /extra, not ranked/); assert.match(await p.textContent('#glass'), /Swift, a.*The glass is gone/); assert.equal(await p.evaluate(async () => { const l = [...document.images]; l.forEach((i) => (i.loading = 'eager')); await Promise.all(l.map((i) => i.decode())); return l.length }), 7)
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'a row of pictures makes the page too wide')
    await p.locator('#glass').screenshot({ path: process.env.LAB_PICTURE || path.join(tmp, 'x.png') })
    for (const where of ['/alone', '/engine/report.html']) {
      await p.goto(url + where); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('.empty')
      await p.evaluate((r) => { localStorage['lab:blood'] = JSON.stringify([r]); localStorage['lab:server'] = 'http://127.0.0.1' }, syntheticRun('blood')); await p.click('#reload'); await p.waitForSelector('#motion'); assert.match(await p.textContent('#overview'), /Blood/)
      await p.setInputFiles('#open', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(syntheticRun('flutter', { speed: 2 }))) }); await p.waitForFunction(() => /Flutter/.test(document.querySelector('#overview').textContent))
      assert.match(await p.textContent('#work'), /✓ best/)
    }
    assert.deepEqual(errors, []); assert.deepEqual(outside, [])
  } finally { await browser.close(); served.close() }
})
