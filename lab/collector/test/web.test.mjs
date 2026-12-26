import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { spawnSync } from 'node:child_process'
import { report } from '../../engine/run.mjs'

let chromium = true; try { createRequire(import.meta.url)('playwright') } catch { chromium = false }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-web-')); test.after(() => fs.rmSync(tmp, { recursive: true, force: true }))

test('synthetic apps in Chromium: pictures, second start, a hang, and the report about them', { skip: !chromium && 'no playwright', timeout: 180000 }, () => {
  for (const a of ['flutter', 'expo', 'blood']) { fs.mkdirSync(path.join(tmp, a)); fs.copyFileSync(new URL('./fake-app.html', import.meta.url), path.join(tmp, a, 'index.html')) }
  const only = 'glass.still,glass.fade-out,gpu.shadow,store.keep', go = (...apps) => spawnSync(process.execPath, [path.join(import.meta.dirname, '../web.cjs'), ...apps.map((a) => `${a}=${path.join(tmp, a)}`), '--out', path.join(tmp, 'out'), '--only', only, '--stall', '5'], { encoding: 'utf8' })
  const good = go('flutter', 'expo'); assert.equal(good.status, 0, good.stdout + good.stderr)
  const hung = go('blood'); assert.equal(hung.status, 1); assert.match(hung.stdout, /no result: gpu\.shadow/); assert.match(hung.stdout, /hung in: gpu\.shadow/)
  const s = report([path.join(tmp, 'out')], path.join(tmp, 'report')); assert.equal(s.places.length, 1); const t = s.places[0].tests
  assert.equal(t['glass.fade-out'].cells.flutter.glass.verdict, 'kept'); assert.equal(t['glass.fade-out'].cells.expo.glass.verdict, 'gone'); assert.equal(t['glass.fade-out'].outcome.expo, 'glass gone')
  assert.equal(t['store.keep'].cells.blood.metrics.kept.value, 1); assert.equal(t['gpu.shadow'].cells.blood, undefined); assert.equal(t['life.start'].cells.flutter.metrics.ms.n, 5); assert.ok(t['life.size'].cells.flutter.metrics.mb.value > 0)
  assert.ok(t['gpu.shadow'].cells.flutter.outside.cpu >= 0); assert.ok(fs.existsSync(path.join(tmp, 'report', t['glass.still'].cells.flutter.shots[0].src)))
})
