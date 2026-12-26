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
  near(S.frameStats(Array.from({ length: 200 }, (_, i) => (i % 2 ? 13 : 20)), 60).low1, 60, 1e-9) // a late clock is not a late picture
  const slow = S.frameStats(Array(16).fill(100), 60); assert.ok(slow.fps_lo !== null && slow.fps_hi < 15); const one = S.frameStats([1700], 60); near(one.fps, 1 / 1.7, 1e-9); assert.equal(one.fps_lo, 0); near(one.fps_hi, 2 / 1.7, 1e-9)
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
  assert.ok(Math.abs(t.rows[0].apps.expo.versus - 4) < 0.01)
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
test('the same place under other names is one place, other places are not', () => {
  const place = (list) => S.analyse(list.map(([app, o, x, machine], i) => ({ data: { ...syntheticRun(app, { seed: i + 1, only: ['work.sort'], ...o }), ...x }, extra: machine && { machine } }))).places
  const web = { platform: 'web', simulator: false }, names = [['flutter', web, { os: 'HeadlessChrome 159.0.1', device: 'X11; Linux x86_64' }, 'M'], ['expo', web, { os: 'Chrome 159.0.1', device: 'browser' }, 'M'], ['blood', web, { os: 'Chrome 159.0.1', device: 'Linux x86_64' }, 'M']]
  let p = place(names); assert.equal(p.length, 1); assert.equal(p[0].label, 'Chrome 159.0.1 on the web, 402 × 874'); assert.equal(Object.keys(p[0].apps).length, 3)
  assert.equal(place([names[0], [...names[1].slice(0, 3), 'N']]).length, 2); assert.equal(place([names[0], ['expo', web, { os: 'Chrome 160.0.1' }, 'M']]).length, 2); assert.equal(place([names[0], ['expo', web, { os: 'Chrome 159.0.1', screen: { width: 390, height: 844, dpr: 2, hz: 60 } }, 'M']]).length, 2)
  p = place([['swift', {}, { os: 'iOS 26.5', device: 'Lab phone' }, 'M'], ['blood', {}, { os: '26.5', device: 'Simulator iOS' }, 'M']]); assert.equal(p.length, 1); assert.equal(p[0].label, 'iOS 26.5 simulator, 402 × 874')
  assert.match(place([['swift', {}, { os: '26.5', device: 'Lab phone' }, 'M'], ['blood', {}, { os: '26.5', device: 'iPhone 18 Pro' }, 'M']])[0].label, /^iPhone 18 Pro simulator, iOS 26.5/)
  assert.equal(place([['swift', {}, { os: '26.5' }, 'M'], ['blood', { simulator: false }, { os: '26.5' }, 'M']]).length, 2)
  assert.equal(place([['swift', { simulator: false }, { os: '26.5', device: 'iPhone18,1' }], ['blood', { simulator: false }, { os: '26.5', device: 'iPhone18,2' }]]).length, 2)
})
const framed = (id, app, x, o = {}) => syntheticRun(app, { only: [id], ...o, change: { [id]: x } }), fill = (n, ms) => Array(n).fill(ms)
test('animated_by code: the worse of the two threads counts, system: the screen’s alone', () => {
  const x = { frames: { all: fill(162, 16.7) }, frames_js: { all: fill(54, 50) }, frame_source: 'ui' }, row = (t, k = 'fps@all') => t.rows.find((r) => r.key === k).values.blood
  let v = row(only('gpu.flip', [framed('gpu.flip', 'blood', { ...x, animated_by: 'code' })])); assert.equal(Math.round(v.value), 20); assert.equal(v.thread, 'code'); near(v.worst, 50)
  for (const by of [{ animated_by: 'system' }, {}]) { v = row(only('gpu.flip', [framed('gpu.flip', 'blood', { ...x, ...by })])); assert.equal(Math.round(v.value), 60); assert.equal(v.thread, 'screen'); assert.equal(Math.round(v.js.fps), 20) }
  v = row(only('gpu.flip', [framed('gpu.flip', 'blood', { frames: { all: fill(54, 50) }, frames_js: { all: fill(162, 16.7) }, frame_source: 'ui', animated_by: 'code' })])); assert.equal(v.thread, 'screen'); assert.equal(Math.round(v.value), 20)
  const jitter = Array.from({ length: 162 }, (_, i) => (i % 2 ? 13 : 20.3)); v = row(only('gpu.flip', [framed('gpu.flip', 'blood', { frames: { all: fill(162, 16.7) }, frames_js: { all: jitter }, frame_source: 'ui', animated_by: 'code' })])); assert.equal(v.thread, 'screen')
  for (const frames of [undefined, {}, { all: [] }]) { const t = only('gpu.flip', [framed('gpu.flip', 'blood', { frames, frames_js: { all: fill(162, 16.7) }, frame_source: 'ui' })]); assert.equal(row(t).thread, 'only code'); assert.equal(t.cells.blood.source, 'js') }
  assert.match(S.validate(framed('gpu.flip', 'blood', { frames_js: { all: [1, 'x'] } })).bad.get('gpu.flip'), /frames_js/)
})
test('a step without a new picture is very slow, not missing', () => {
  const x = { frames: { 100: fill(102, 16.7), 400: fill(102, 16.7), 1000: fill(16, 100), 2500: [] }, frames_js: { 2500: fill(102, 16.7) }, frame_source: 'ui' }, t = only('motion.canvas', [framed('motion.canvas', 'blood', x), framed('motion.canvas', 'flutter', { frames: Object.fromEntries([100, 400, 1000, 2500].map((k) => [k, fill(102, 16.7)])), frame_source: 'ui' })]), at = (k) => t.rows.find((r) => r.key === `fps@${k}`)
  assert.equal(at(1000).apps.blood.verdict, 'behind'); assert.equal(at(1000).apps.flutter.verdict, 'best'); assert.equal(at(2500).values.blood.seen, 0); assert.ok(at(2500).values.blood.value < 0.6); assert.equal(at(2500).apps.flutter.verdict, 'best'); assert.ok(at(2500).values.blood.worst >= 1700); assert.equal(at(100).apps.blood.verdict, 'smooth')
})
test('the longest freeze is a number of its own', () => {
  const run = (app, stop, seed) => framed('net.smooth', app, { frames: { all: [...fill(200, 16.7), stop] }, frame_source: 'ui' }, { seed }), five = (app, stop) => [1, 2, 3, 4, 5].map((s) => run(app, stop + s, s)), row = (l) => only('net.smooth', l).rows.find((r) => r.key === 'freeze')
  const r = row([...five('blood', 660), ...five('flutter', 30)]); assert.equal(r.values.blood.n, 5); near(r.values.blood.value, 663); assert.equal(r.apps.blood.verdict, 'behind'); assert.equal(r.apps.flutter.verdict, 'best')
  assert.equal(row([run('blood', 660, 1), run('flutter', 30, 1)]).apps.blood.verdict, 'unsure')
  assert.equal(only('net.smooth', [framed('net.smooth', 'blood', { frames: { all: [16.7, 16.7] }, frame_source: 'ui' })]).rows[0].values.blood.lo, null)
})
test('all at the limit of the screen is “all smooth” and counts for nobody', () => {
  const at60 = (app) => framed('gpu.shadow', app, { frames: { all: fill(162, 16.67) }, frame_source: 'ui' }), p = S.analyse(['flutter', 'expo'].map((a) => ({ data: at60(a) }))).places[0]
  assert.deepEqual(p.tests['gpu.shadow'].outcome, { flutter: 'smooth', expo: 'smooth' }); assert.equal(p.score.gpu.flutter.smooth, 1); assert.equal(p.score.gpu.flutter.tie, 0); assert.match(p.words.groups.gpu, /All smooth in 1 test/)
  const both30 = ['flutter', 'expo'].map((a) => framed('gpu.shadow', a, { frames: { all: fill(81, 33.3) }, frame_source: 'ui' })); assert.deepEqual(only('gpu.shadow', both30).outcome, { flutter: 'tie', expo: 'tie' })
})
test('an unknown refresh rate is taken from the others on the same screen, and said so', () => {
  const a = syntheticRun('flutter', { only: ['gpu.shadow'] }), b = syntheticRun('blood', { only: ['gpu.shadow'] }); b.screen.hz = null; const p = S.analyse([{ data: a }, { data: b }]).places[0]; assert.equal(p.apps.blood.hz, 60); assert.equal(p.apps.blood.hz_from, 'others'); assert.ok(p.tests['gpu.shadow'].cells.blood.frames.all.dropped !== null)
})
test('with one framework, the words still tell its distance to Swift', () => {
  const slow = (app, ms) => ({ data: framed('gpu.shadow', app, { frames: { all: fill(Math.round(2700 / ms), ms) }, frame_source: 'ui' }) })
  assert.match(S.analyse([slow('swift', 16.7), slow('blood', 50)]).places[0].words.groups.gpu, /^Blood is clearly worse than Swift in at least one number in 1 test: “/); assert.match(S.analyse([slow('swift', 16.7), slow('blood', 16.7)]).places[0].words.groups.gpu, /Nothing stands out/)
})
test('noisy numbers are flagged, and win only when even their ranges are apart', () => {
  const wild = [1850, 2246, 5603, 9715, 13230]; assert.equal(S.summarize(wild).noisy, true); assert.equal(S.summarize([10, 10.5, 9.8, 10.1, 10]).noisy, false); assert.equal(S.summarize([1, 9, 9], true).noisy, false)
  const pair = (a, b) => only('work.primes', [vals('work.primes', 'flutter', 'ms', a), vals('work.primes', 'expo', 'ms', b)]).outcome, spiky = [10, 10, 10, 10, 10, 10, 10, 30, 30, 30]
  assert.equal(S.summarize(spiky).noisy, true); assert.equal(pair(spiky, fill(10, 12)).flutter, 'tie'); assert.equal(pair(spiky, fill(10, 90)).flutter, 'win')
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
