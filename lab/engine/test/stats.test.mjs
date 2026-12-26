import test from 'node:test'
import assert from 'node:assert/strict'
import * as S from '../stats.mjs'
import { syntheticRun, dice } from './synthetic.mjs'

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not near ${b}`)
const only = (id, runs) => S.analyse(runs.map((data) => ({ data }))).places[0].tests[id]
const vals = (id, app, metric, v, o = {}) => syntheticRun(app, { only: [id], ...o, change: { [id]: { samples: { [metric]: v }, metrics: {} } } })

test('median, spread and ends', () => {
  const s = S.summarize([1, 2, 3, 4, 100])
  assert.equal(s.median, 3); assert.equal(s.mean, 22); near(s.p5, 1.2); near(s.p95, 80.8); near(s.sd, Math.sqrt((441 + 400 + 361 + 324 + 6084) / 4)); assert.equal(s.n, 5)
  assert.ok(s.lo >= 1 && s.lo <= 3 && s.hi >= 3 && s.hi <= 100)
})
test('the interval is the same every time and holds the true median about 95 % of the time', () => {
  assert.deepEqual(S.medianInterval([5, 6, 7, 8, 9, 10]), S.medianInterval([5, 6, 7, 8, 9, 10]))
  const roll = dice(77); let inside = 0
  for (let k = 0; k < 300; k++) { const [lo, hi] = S.medianInterval(Array.from({ length: 30 }, roll), 400); if (lo <= 0.5 && hi >= 0.5) inside++ }
  assert.ok(inside / 300 > 0.89 && inside / 300 < 0.99, String(inside / 300))
})
test('under five rounds there is no interval', () => { const s = S.summarize([1, 2, 3, 4]); assert.equal(s.lo, null); assert.equal(S.differs(s, S.summarize([9, 9, 9, 9, 9])), null) })

test('frames: average, slowest 1 %, dropped', () => {
  const f = [...Array(198).fill(1000 / 60), 1000 / 20, 1000 / 20], s = S.frameStats(f, 60)
  near(s.fps, 200000 / (198 * (1000 / 60) + 100), 1e-6); near(s.low1, 20, 1e-6); near(s.worst, 50); near(s.dropped, 4 / 204)
  assert.ok(s.fps_lo <= s.fps && s.fps <= s.fps_hi)
  assert.equal(S.frameStats(f, undefined).dropped, null)
  near(S.frameStats(f, 120).dropped, (198 + 10) / (198 + 10 + 200))
  assert.equal(S.frameStats([16, 17], 60).fps_lo, null)
})

test('a difference needs both: intervals apart and over 5 %', () => {
  const m = (value, lo, hi) => ({ value, lo, hi })
  assert.equal(S.differs(m(10, 9.9, 10.1), m(10.4, 10.3, 10.5)), false)
  assert.equal(S.differs(m(10, 8, 12), m(14, 11, 17)), false)
  assert.equal(S.differs(m(10, 9.9, 10.1), m(11, 10.9, 11.1)), true)
})
test('clear best, level, behind, ratio, and Swift is never ranked', () => {
  const t = only('work.primes', [vals('work.primes', 'flutter', 'ms', [10, 10.1, 9.9, 10, 10.2]), vals('work.primes', 'expo', 'ms', [20, 20.1, 19.9, 20, 20.2]), vals('work.primes', 'swift', 'ms', [5, 5.1, 4.9, 5, 5.2])])
  assert.equal(t.rows[0].best, 'flutter'); assert.equal(t.rows[0].clear, true); assert.equal(t.rows[0].apps.expo.ratio, 2)
  assert.deepEqual(t.outcome, { flutter: 'win', expo: 'behind', swift: 'control' }); assert.equal(t.rows[0].apps.swift.ratio, 0.5)
  const l = only('work.primes', [vals('work.primes', 'flutter', 'ms', [10, 10.1, 9.9, 10, 10.2]), vals('work.primes', 'expo', 'ms', [10.1, 10.2, 10, 10.1, 10.3])])
  assert.deepEqual(l.outcome, { flutter: 'tie', expo: 'tie' })
})
test('more is better where the catalogue says so, and counts need no rounds', () => {
  const count = (app, ok) => syntheticRun(app, { only: ['image.formats'], change: { 'image.formats': { metrics: { ok }, samples: {} } } })
  const t = only('image.formats', [count('flutter', 5), count('expo', 7)]); assert.equal(t.outcome.expo, 'win'); assert.equal(t.outcome.flutter, 'behind')
})
test('memory is not a count: one value is too few', () => {
  const run = (app, v) => ({ data: syntheticRun(app, { only: ['store.keys'] }), extra: { runner: [{ id: 'life.memory', status: 'pass', metrics: { menu_mb: v, end_mb: v } }] } })
  assert.deepEqual(S.analyse([run('flutter', 100), run('expo', 300)]).places[0].tests['life.memory'].outcome, { flutter: 'unsure', expo: 'unsure' })
})

test('debug and release are not compared', () => {
  const t = only('work.sort', [syntheticRun('flutter'), syntheticRun('expo', { mode: 'debug', speed: 3 }), syntheticRun('blood')])
  assert.equal(t.rows[0].apps.expo.verdict, 'not comparable'); assert.match(t.rows[0].apps.expo.reason, /build mode: debug, the others release/); assert.equal(t.outcome.expo, 'not comparable'); assert.notEqual(t.outcome.flutter, 'win')
})
test('real glass and drawn glass are not compared, but how does not matter for computing', () => {
  const runs = [syntheticRun('flutter', { how: 'drawn' }), syntheticRun('expo', { how: 'system', speed: 2 })]
  assert.match(only('glass.move', runs).rows[0].apps.expo.reason ?? only('glass.move', runs).rows[0].apps.flutter.reason, /way it is made/)
  assert.equal(only('work.sort', runs).outcome.flutter, 'win')
})
test('screen frames and code-thread frames are not compared', () => {
  const js = syntheticRun('expo', { only: ['gpu.shadow'] }); js.tests[0].frame_source = 'js'
  assert.ok(Object.values(only('gpu.shadow', [syntheticRun('flutter', { only: ['gpu.shadow'] }), js]).rows[0].apps).some((a) => /source of frame times/.test(a.reason ?? '')))
})
test('simulator, phone and web are kept in different sections', () => {
  const r = S.analyse([syntheticRun('flutter'), syntheticRun('expo', { simulator: false }), syntheticRun('blood', { platform: 'web' })].map((data) => ({ data })))
  assert.equal(r.places.length, 3); for (const p of r.places) assert.equal(Object.keys(p.apps).length, 1)
  assert.ok(r.places.every((p) => !Object.values(p.tests).some((t) => Object.values(t.outcome).includes('win'))))
})
test('two machines that call their browser the same are kept apart', () => {
  const r = S.analyse([{ data: syntheticRun('flutter', { platform: 'web' }), extra: { machine: 'A' } }, { data: syntheticRun('expo', { platform: 'web' }), extra: { machine: 'B' } }]); assert.equal(r.places.length, 2)
})
test('several runs are pooled, the same run twice is not', () => {
  const one = vals('net.many', 'flutter', 'all_ms', [10], { seed: 1 }), more = [2, 3, 4, 5].map((seed) => vals('net.many', 'flutter', 'all_ms', [10 + seed / 10], { seed }))
  assert.equal(only('net.many', [one, structuredClone(one)]).rows[0].values.flutter.n, 1); assert.equal(only('net.many', [one, ...more]).rows[0].values.flutter.n, 5)
})
test('fail, unsupported and skip are counted as what they are', () => {
  const p = S.analyse([{ data: syntheticRun('expo', { change: { 'motion.list': { status: 'fail', reason: 'synthetic' }, 'share.zoom': { status: 'unsupported', reason: 'synthetic' }, 'camera.start': { status: 'skip', reason: 'synthetic' } } }) }, { data: syntheticRun('flutter') }]).places[0]
  assert.equal(p.score.motion.expo.fail, 1); assert.equal(p.score.share.expo.unsupported, 1); assert.equal(p.score.camera.expo.skip, 1); assert.deepEqual(p.tests['motion.list'].cells.expo.frames, {}); assert.match(p.words.groups.motion, /Expo failed “Long list”/)
})

test('checking says what is wrong and never fixes it', () => {
  assert.deepEqual(S.validate(null).errors, ['this is not a run'])
  const r = syntheticRun('flutter'); assert.deepEqual(S.validate(r).errors, []); assert.equal(S.validate(r).bad.size, 0)
  assert.match(S.validate({ ...r, schema: 2 }).errors[0], /schema/); assert.match(S.validate({ ...r, mode: 'fast' }).errors[0], /mode/); assert.match(S.validate({ ...r, app: 'cordova' }).errors[0], /unknown app/)
  const bad = (id, change) => S.validate(syntheticRun('flutter', { only: [id], change: { [id]: change } })).bad.get(id)
  assert.match(bad('work.sort', { metrics: { ms: '12' }, samples: {} }), /not a number/); assert.match(bad('work.sort', { samples: { ms: [1, null] } }), /list of numbers/)
  assert.match(bad('work.sort', { samples: {}, metrics: {} }), /no numbers/); assert.match(bad('gpu.shadow', { frames: { all: [16, -1] } }), /above 0/); assert.match(bad('gpu.shadow', { frame_source: 'gpu' }), /frame_source/); assert.match(bad('ui.date', { status: 'ok' }), /status/)
  assert.ok(S.validate(syntheticRun('flutter', { only: ['gpu.blur'], change: { 'gpu.blur': { frames: { 1: [16], 9: [16] } } } })).warnings.some((w) => /unknown step 9/.test(w)))
  assert.ok(S.validate({ ...r, tests: [{ id: 'made.up', status: 'pass' }] }).warnings.some((w) => /not in the catalogue/.test(w)))
  assert.ok(S.validate(syntheticRun('flutter', { hz: 60, only: ['gpu.shadow'], change: { 'gpu.shadow': { frames: { all: Array(60).fill(8.3) } } } })).warnings.some((w) => /One of the two is wrong/.test(w)))
  const out = S.analyse([{ data: syntheticRun('flutter', { change: { 'work.sort': { samples: { ms: ['x'] } } } }) }]); assert.equal(out.places[0].tests['work.sort'], undefined); assert.ok(out.problems.some((p) => /work.sort is left out/.test(p.text)))
})
test('a failure with broken numbers is still a failure', () => {
  const p = S.analyse([{ data: syntheticRun('expo', { only: ['motion.canvas'], change: { 'motion.canvas': { status: 'fail', reason: 'synthetic', frames: { 100: [0] }, frame_source: '' } } }) }]).places[0]; assert.equal(p.score.motion.expo.fail, 1); assert.deepEqual(p.tests['motion.canvas'].rows, [])
})
test('variants are shown, but never ranked or counted', () => {
  const base = [syntheticRun('flutter', { speed: 2 }), syntheticRun('expo', { speed: 3 }), syntheticRun('swift')], extra = structuredClone(base)
  for (const [i, v] of [[1, 'expo-ui'], [2, 'swiftui']]) for (const t of base[i].tests.filter((t) => ['glass.move', 'work.sort'].includes(t.id))) extra[i].tests.push({ ...structuredClone(t), id: `${t.id}@${v}`, status: 'pass', samples: { ms: [1, 1, 1, 1, 1] } })
  const run = (l) => S.analyse(l.map((data) => ({ data }))), a = run(base), b = run(extra), p = b.places[0]
  assert.deepEqual(p.score, a.places[0].score); assert.deepEqual(p.words, a.places[0].words); assert.deepEqual(p.tests['work.sort'].rows, a.places[0].tests['work.sort'].rows); assert.equal(b.problems.length, a.problems.length); assert.equal(p.apps.swift.runs[0].tests, a.places[0].apps.swift.runs[0].tests)
  assert.deepEqual(Object.keys(p.tests['work.sort'].variants), ['expo-ui', 'swiftui']); assert.equal(p.tests['work.sort'].variants['expo-ui'].expo.metrics.ms.value, 1); assert.ok(p.tests['glass.move'].variants.swiftui.swift.frames.all.fps > 50); assert.match(S.toCsv(b), /work\.sort,expo-ui,expo,.*not ranked/)
  assert.ok(S.validate({ ...base[0], tests: [{ id: 'made.up@x', status: 'pass' }, { id: 'work.sort@', status: 'pass' }, { id: 'work.sort@a@b', status: 'pass' }] }).warnings.filter((w) => /not in the catalogue/.test(w)).length === 3); assert.match(S.validate({ ...base[0], tests: [{ id: 'work.sort@x', status: 'pass' }] }).bad.get('work.sort@x'), /no numbers/)
  const alone = structuredClone(base[2]); alone.tests = [extra[2].tests.at(-1)]; assert.ok(run([alone]).places[0].tests[alone.tests[0].id.split('@')[0]])
})
test('csv keeps commas and quotes in place', () => {
  const csv = S.toCsv(S.analyse([{ data: syntheticRun('expo', { only: ['motion.list'], change: { 'motion.list': { status: 'fail', reason: 'a, "b"\nc' } } }) }])); assert.ok(csv.includes('"a, ""b""\nc"'))
})
