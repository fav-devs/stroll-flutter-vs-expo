import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { createRequire } from 'node:module'
import { report, page } from '../run.mjs'
import { syntheticRun } from './synthetic.mjs'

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

test('build time and size from build.json reach the right app', () => {
  const dir = path.join(tmp, 'ci/flutter'); fs.mkdirSync(path.join(dir, 'results/flutter/x'), { recursive: true }); fs.writeFileSync(path.join(dir, 'build.json'), '{"app":"flutter","build_s":100,"size_kb":20480}'); fs.writeFileSync(path.join(dir, 'results/flutter/x/run.json'), JSON.stringify(syntheticRun('flutter')))
  const t = report([path.join(tmp, 'ci')], path.join(tmp, 'ci-report')).places[0].tests; assert.equal(t['life.build'].cells.flutter.metrics.s.value, 100); assert.equal(t['life.size'].cells.flutter.metrics.mb.value, 20)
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
    for (const where of ['/alone', '/engine/report.html']) {
      await p.goto(url + where); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('.empty')
      await p.evaluate((r) => { localStorage['lab:blood'] = JSON.stringify([r]); localStorage['lab:server'] = 'http://127.0.0.1' }, syntheticRun('blood')); await p.click('#reload'); await p.waitForSelector('#motion'); assert.match(await p.textContent('#overview'), /Blood/)
      await p.setInputFiles('#open', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(syntheticRun('flutter', { speed: 2 }))) }); await p.waitForFunction(() => /Flutter/.test(document.querySelector('#overview').textContent))
      assert.match(await p.textContent('#work'), /✓ best/)
    }
    assert.deepEqual(errors, []); assert.deepEqual(outside, [])
  } finally { await browser.close(); served.close() }
})
