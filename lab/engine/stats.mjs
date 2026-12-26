// The statistics of the lab. Pure: no files, no page, so Node and the browser use the very same code.
import { tests, groups } from '../catalogue.mjs'

export const NAMES = { flutter: 'Flutter', expo: 'Expo', blood: 'Blood', swift: 'Swift' }
export const ORDER = ['flutter', 'expo', 'blood', 'swift']
export const CONTROL = 'swift' // shown beside the others, never ranked
const byId = new Map(tests.map((t) => [t.id, t]))
/** An app may save extra entries as `<id>@<variant>`, for example glass.move@swiftui. They are shown, but never ranked or counted. */
export const variantOf = (id) => /^[^@]+@([a-z][a-z0-9-]{0,31})$/.exec(id)?.[1] ?? ''
const defOf = (id) => (typeof id !== 'string' ? undefined : byId.get(variantOf(id) ? id.split('@')[0] : id))
const STATUS = ['pass', 'fail', 'unsupported', 'skip', 'look'], HOW = ['system', 'library', 'drawn', 'none'], MODES = ['release', 'profile', 'debug']
const MIN_ROUNDS = 5, MIN_TIME = 1000, REAL = 0.05, NOISY = 0.5
const STEP_TIME = 1700 // every step in the catalogue lasts 2 s, and the first 300 ms are not saved
// Tests about not getting stuck. One long stop disappears in an average, so its length is a number of its own.
const FREEZE = new Set(['motion.busy', 'net.smooth', 'work.away', 'share.push'])
// Tests in which a real system control and an imitation of it are two different jobs.
const howMatters = (id) => /^(ui|glass)\./.test(id) || id === 'share.zoom' || id === 'share.push'
// A count is simply right or wrong. It has no spread, so it needs no rounds.
const isCount = (id, unit) => unit === '' || unit === '×' || unit === 'MP' || unit.startsWith('of ') || id === 'life.size'
const number = (x) => typeof x === 'number' && Number.isFinite(x)

// ── Numbers ──
export function quantile(sorted, q) {
  if (!sorted.length) return NaN
  const at = (sorted.length - 1) * q, i = Math.floor(at)
  return i + 1 < sorted.length ? sorted[i] + (sorted[i + 1] - sorted[i]) * (at - i) : sorted[i]
}
const mean = (v) => v.reduce((a, b) => a + b, 0) / v.length
/** Same numbers in, same intervals out: the dice always start at the same place. */
function dice(seed = 1) { return () => (seed = (seed * 48271) % 2147483647) / 2147483647 }

/** 95 % bootstrap interval of the median. */
export function medianInterval(values, rounds = 1000) {
  const n = values.length, roll = dice(), pick = new Float64Array(n), medians = new Float64Array(rounds)
  for (let r = 0; r < rounds; r++) { for (let i = 0; i < n; i++) pick[i] = values[Math.floor(roll() * n)]; pick.sort(); medians[r] = quantile(pick, 0.5) }
  medians.sort(); return [quantile(medians, 0.025), quantile(medians, 0.975)]
}

export function summarize(values, count = false) {
  const s = Float64Array.from(values).sort(), n = s.length, m = mean(values), median = quantile(s, 0.5), p5 = quantile(s, 0.05), p95 = quantile(s, 0.95)
  const [lo, hi] = count ? [s[0], s[n - 1]] : n >= MIN_ROUNDS ? medianInterval(values) : [null, null]
  return { n, value: median, lo, hi, median, mean: m, sd: n > 1 ? Math.sqrt(values.reduce((a, v) => a + (v - m) ** 2, 0) / (n - 1)) : null, p5, p95, min: s[0], max: s[n - 1], noisy: !count && n > 2 && p95 - p5 > NOISY * Math.abs(median) }
}

const fpsOf = (f) => 1000 / mean(f), sum = (f) => f.reduce((a, b) => a + b, 0)
/** Frames per second if every frame were as slow as the slowest 1 %. */
function low1Of(f) { const s = Float64Array.from(f).sort(), k = Math.max(1, Math.round(s.length / 100)); return 1000 / mean(Array.from(s.subarray(s.length - k))) }
/** How many screen refreshes a frame took. A picture can only change with the screen, so 14 or 20 ms on a 60 Hz screen are both one refresh and only the clock was late. */
const refreshes = (f, hz) => Math.max(1, Math.round((f * hz) / 1000))

export function frameStats(frames, hz) {
  const n = frames.length, s = Float64Array.from(frames).sort(), known = number(hz) && hz > 0, even = known ? frames.map((f) => (refreshes(f, hz) * 1000) / hz) : frames
  let dropped = null
  if (known) { let missed = 0; for (const f of frames) missed += refreshes(f, hz) - 1; dropped = missed / (missed + n) }
  const time = sum(frames), out = { n, time, fps: fpsOf(frames), low1: low1Of(even), median: quantile(s, 0.5), p95: quantile(s, 0.95), worst: s[n - 1], dropped, fps_lo: null, fps_hi: null, low1_lo: null, low1_hi: null }
  if (time < MIN_TIME) return out // under a second says nothing about smoothness
  // Hardly any frame in a whole second or more is a clear answer: slow. The true rate lies between none and one frame more.
  if (n < 5) return Object.assign(out, { fps_lo: 0, fps_hi: ((n + 1) * 1000) / time, low1_lo: 0, low1_hi: ((n + 1) * 1000) / time })
  // Slow frames come in groups, so whole blocks of neighbours are drawn, not single frames.
  const roll = dice(), B = Math.min(12, Math.max(1, Math.floor(n / 5))), a = [], b = [], pick = new Array(n), flat = new Array(n)
  for (let r = 0; r < 300; r++) { for (let i = 0; i < n;) { let j = Math.floor(roll() * (n - B + 1)); for (let k = 0; k < B && i < n; k++, i++, j++) { pick[i] = frames[j]; flat[i] = even[j] } } a.push(fpsOf(pick)); b.push(low1Of(flat)) }
  a.sort((x, y) => x - y); b.sort((x, y) => x - y)
  return Object.assign(out, { fps_lo: quantile(a, 0.025), fps_hi: quantile(a, 0.975), low1_lo: quantile(b, 0.025), low1_hi: quantile(b, 0.975) })
}

/**
 * The frames of one step of one test, the way a person saw them. → {list, seen, thread, js} or null
 * - Normally that is `frames`, the thread that draws.
 * - With animated_by "code" the code thread works out every picture, so the worse of the two threads counts.
 * - An empty step beside filled ones was measured and showed nothing new: that is one frame as long as the step. The same goes for
 *   a long silence after the last frame. How long the step was, the other thread knows, or the catalogue (2 s).
 * - If the test has no `frames` at all, `frames_js` is all there is.
 */
export function effectiveFrames(t, def, step, hz) {
  const all = t.frames ?? {}, js = t.frames_js?.[step]?.length ? t.frames_js[step] : null
  const measured = all[step] !== undefined && (all[step].length || Object.values(all).some((f) => f?.length))
  if (!measured) return js && { list: js, seen: js.length, thread: 'only code', js: null }
  const list = [...all[step]], quiet = Math.max(js ? sum(js) : 0, def.steps ? STEP_TIME : 0) - sum(list), longest = list.length ? Math.max(...list) : 0
  if (quiet > Math.max(2 * longest, 300)) list.push(quiet)
  const mine = { list, seen: all[step].length, thread: 'screen', js }
  if (t.animated_by !== 'code' || !js) return mine
  const a = fpsOf(list), b = fpsOf(js), stop = (f) => refreshes(Math.max(...f), hz || 60)
  return b < a * 0.98 || (b <= a * 1.02 && stop(js) > stop(list)) ? { list: js, seen: js.length, thread: 'code', js } : mine
}

// ── Checking ──
/** Says what is wrong with a run. `errors` make the run unusable, `bad` lists tests that are left out, `warnings` are only told. */
export function validate(run) {
  const errors = [], warnings = [], bad = new Map()
  if (!run || typeof run !== 'object' || Array.isArray(run)) return { errors: ['this is not a run'], warnings, bad }
  if (run.schema !== 1) errors.push(`schema is ${JSON.stringify(run.schema)}, not 1`)
  for (const k of ['app', 'run', 'framework', 'platform', 'os', 'device']) if (typeof run[k] !== 'string' || !run[k]) errors.push(`${k} is missing`)
  if (!MODES.includes(run.mode)) errors.push(`mode is ${JSON.stringify(run.mode)}, not release, profile or debug`)
  if (typeof run.simulator !== 'boolean') errors.push('simulator is not true or false')
  if (run.app && !NAMES[run.app]) errors.push(`unknown app ${JSON.stringify(run.app)}`)
  if (Number.isNaN(Date.parse(run.started))) errors.push('started is not a date')
  for (const k of ['width', 'height', 'dpr']) if (!(run.screen?.[k] > 0)) warnings.push(`screen.${k} is missing`)
  if (!(run.screen?.hz > 0)) warnings.push('screen.hz is missing. The rate of the other apps on the same screen is used, if there is one')
  if (!Array.isArray(run.tests)) return { errors: [...errors, 'tests is not a list'], warnings, bad }
  const seen = new Set()
  run.tests.forEach((t, i) => {
    const id = t?.id, def = defOf(id), wrong = []
    if (!def) { warnings.push(`test ${i + 1} (${JSON.stringify(id)}) is not in the catalogue`); return }
    if (seen.has(id)) warnings.push(`${id} is in it twice, the last one counts`)
    seen.add(id)
    if (!STATUS.includes(t.status)) wrong.push(`status is ${JSON.stringify(t.status)}`)
    if (t.how !== undefined && !HOW.includes(t.how)) wrong.push(`how is ${JSON.stringify(t.how)}`)
    if (['fail', 'unsupported', 'skip'].includes(t.status) && !t.reason) warnings.push(`${id} is ${t.status} without a reason`)
    for (const [k, v] of Object.entries(t.metrics ?? {})) { if (def.metrics[k] && !number(v)) wrong.push(`${k} is ${JSON.stringify(v)}, not a number`); if (!def.metrics[k] && !number(v) && typeof v !== 'string' && typeof v !== 'boolean') warnings.push(`${id}: extra value ${k} can’t be shown`) }
    for (const [k, v] of Object.entries(t.samples ?? {})) if (!Array.isArray(v) || !v.length || !v.every(number)) wrong.push(`samples.${k} is not a list of numbers`)
    if (def.frames && Object.keys(t.frames ?? {}).length) {
      const allowed = def.steps ? def.steps.map(String) : ['all']
      for (const [k, v] of Object.entries(t.frames)) {
        if (!allowed.includes(k)) warnings.push(`${id}: unknown step ${k}`)
        if (!Array.isArray(v) || !v.every((x) => number(x) && x > 0)) wrong.push(`frames.${k} is not a list of times above 0`)
      }
      if (def.steps && t.status === 'pass') for (const s of allowed) if (!t.frames[s]) warnings.push(`${id}: step ${s} is missing`)
      if (!['ui', 'js', 'raf'].includes(t.frame_source)) wrong.push('frame_source is not ui, js or raf')
      if (run.screen?.hz > 0) for (const [k, v] of Object.entries(t.frames)) if (Array.isArray(v) && v.length > 30 && fpsOf(v) > run.screen.hz * 1.1) warnings.push(`${id} ${k}: ${Math.round(fpsOf(v))} frames per second on a ${run.screen.hz} Hz screen. One of the two is wrong`)
    }
    for (const [k, v] of Object.entries(t.frames_js ?? {})) if (!Array.isArray(v) || !v.every((x) => number(x) && x > 0)) wrong.push(`frames_js.${k} is not a list of times above 0`)
    if (t.animated_by !== undefined && !['code', 'system'].includes(t.animated_by)) warnings.push(`${id}: animated_by is ${JSON.stringify(t.animated_by)}, not code or system`)
    const has = Object.keys(def.metrics).some((k) => number(t.metrics?.[k]) || t.samples?.[k]?.length) || [t.frames, t.frames_js].some((x) => Object.values(x ?? {}).some((f) => f?.length))
    if (def.kind === 'measure' && t.status === 'pass' && !has) wrong.push('it says pass but has no numbers')
    else if (t.status === 'pass') for (const k of Object.keys(def.metrics)) if (!number(t.metrics?.[k]) && !t.samples?.[k]?.length) warnings.push(`${id}: ${k} is missing`)
    // A test that failed stays a failure, whatever its half-finished numbers look like: they are never used.
    if (wrong.length && ['fail', 'unsupported', 'skip'].includes(t.status)) { warnings.push(`${id}: ${wrong.join('; ')}`); bad.delete(id) }
    else if (wrong.length) bad.set(id, wrong.join('; ')); else bad.delete(id)
  })
  return { errors, warnings, bad }
}

// ── Comparing ──
const screenOf = (r) => `${r.screen?.width ?? '?'} × ${r.screen?.height ?? '?'}`
const osOf = (r) => (r.platform === 'web' ? r.os.replace(/^Headless/i, '') : /\d+(\.\d+)*/.exec(r.os)?.[0] ?? r.os)
/** Apps name the same place differently. On the web and in a simulator the device's name means nothing, but the computer does. On a real phone the device counts. */
const placeKey = (r, x) => [r.platform, osOf(r), screenOf(r), ...(r.platform === 'web' ? ['web', x?.machine ?? ''] : r.simulator ? ['simulator', x?.machine ?? ''] : ['device', r.device])].join('|')
function placeName(runs) {
  const r = runs[0].data, system = r.platform === 'ios' ? 'iOS' : r.platform === 'android' ? 'Android' : r.platform
  if (r.platform === 'web') return `${osOf(r)} on the web, ${screenOf(r)}`
  if (!r.simulator) return `${r.device}, ${system} ${osOf(r)}`
  const model = runs.map((x) => x.data.device).find((d) => /^(iPhone|iPad|Pixel)\b.*\d/.test(d))
  return `${model ? `${model} simulator, ${system} ${osOf(r)}` : `${system} ${osOf(r)} simulator`}, ${screenOf(r)}`
}
/** Only when the intervals are apart AND the gap is over 5 %. If a number is noisy, even the ranges of its rounds must be apart. null: not enough rounds to tell. */
export function differs(a, b) {
  if (a.lo === null || b.lo === null) return null
  const base = Math.min(Math.abs(a.value), Math.abs(b.value)), gap = Math.abs(a.value - b.value)
  if ((a.noisy || b.noisy) && !(a.p95 < b.p5 || b.p95 < a.p5)) return false
  return (a.hi < b.lo || b.hi < a.lo) && gap > REAL * base
}

/** entries: [{app, value, lo, hi, n, mode, how, source}]. Gives every app a verdict, a ratio to the best and, where it can't be compared, the reason. */
export function compare(entries, better, { how = false, smooth = null } = {}) {
  const out = {}, traits = (e) => ({ 'build mode': e.mode, ...(how && { 'way it is made': e.how ?? '?' }), ...(e.source && { 'source of frame times': e.source }) })
  const sets = new Map()
  for (const e of entries) { const k = JSON.stringify(traits(e)); sets.has(k) ? sets.get(k).push(e) : sets.set(k, [e]) }
  const ranked = (s) => s.filter((e) => e.app !== CONTROL).length
  const main = [...sets.values()].sort((a, b) => ranked(b) - ranked(a) || b.length - a.length || MODES.indexOf(a[0].mode) - MODES.indexOf(b[0].mode))[0] ?? []
  for (const e of entries) if (!main.includes(e)) {
    const a = traits(e), b = traits(main[0]), k = Object.keys(a).filter((k) => a[k] !== b[k])
    out[e.app] = { verdict: 'not comparable', ratio: null, reason: k.map((k) => `different ${k}: ${a[k]}, the others ${b[k]}`).join('; ') }
  }
  const field = main.filter((e) => e.app !== CONTROL), sign = better === 'more' ? -1 : 1
  if (!field.length) { for (const e of main) out[e.app] = { verdict: 'control', ratio: null }; return { apps: out, best: null, clear: false } }
  const best = field.reduce((a, b) => (sign * (b.value - a.value) < 0 ? b : a))
  const ratio = (e) => (e.value === best.value ? 1 : better === 'more' ? (e.value ? best.value / e.value : null) : best.value ? e.value / best.value : null)
  const marks = field.map((e) => (e === best ? false : differs(e, best)))
  const clear = field.length > 1 && field.every((e, i) => e === best || marks[i] === true)
  field.forEach((e, i) => { out[e.app] = { ratio: ratio(e), verdict: field.length === 1 ? 'alone' : e === best ? (clear ? 'best' : marks.every((m, j) => field[j] === best || m === null) ? 'unsure' : 'level') : marks[i] === null ? 'unsure' : marks[i] ? 'behind' : 'level' } })
  for (const e of main) if (e.app === CONTROL) out[e.app] = { verdict: 'control', ratio: ratio(e) }
  // Beside the ranking: how each app stands against the control, if that is a real difference. Over 1 is worse than the control.
  const c = main.find((e) => e.app === CONTROL); if (c) for (const e of field) if (differs(e, c)) out[e.app].versus = better === 'more' ? (e.value ? c.value / e.value : null) : c.value ? e.value / c.value : null
  // Everyone as fast as the screen can show: that says nothing about who is faster.
  if (smooth && field.length > 1 && field.every(smooth)) { for (const e of field) Object.assign(out[e.app], { verdict: 'smooth', ratio: 1 }); return { apps: out, best: null, clear: false } }
  return { apps: out, best: field.length > 1 ? best.app : null, clear }
}

/** Fewer points for the chart: each stands for a few frames and shows the slowest of them. */
export function thin(frames, most = 400) {
  const step = Math.ceil(frames.length / most)
  return step === 1 ? frames.map((f) => +f.toFixed(1)) : Array.from({ length: Math.ceil(frames.length / step) }, (_, i) => +Math.max(...frames.slice(i * step, (i + 1) * step)).toFixed(1))
}

/**
 * runs: [{data, extra?, name?}]. `extra` is what the collector saw from outside: {machine, gpu, marks, runner, shots, glass}.
 * Answers with one section per place (same device, system, simulator or not). Runs from different places are never compared.
 */
export function analyse(input) {
  const problems = [], newest = new Map()
  for (const { data, extra, name } of input) {
    const v = validate(data), who = name ?? data?.run ?? 'a run'
    for (const e of v.errors) problems.push({ run: who, level: 'error', text: e })
    if (v.errors.length) { problems.push({ run: who, level: 'error', text: 'The whole run is left out.' }); continue }
    const old = newest.get(data.run)
    if (old && (old.data.tests.length > data.tests.length || (old.data.tests.length === data.tests.length && old.extra))) continue
    newest.set(data.run, { data, extra: extra ?? old?.extra, v, who })
  }
  const places = new Map()
  for (const r of [...newest.values()].sort((a, b) => Date.parse(a.data.started) - Date.parse(b.data.started))) {
    for (const w of r.v.warnings) problems.push({ run: r.who, level: 'warning', text: w })
    for (const [id, w] of r.v.bad) problems.push({ run: r.who, level: 'error', text: `${id} is left out: ${w}` })
    const k = placeKey(r.data, r.extra); if (!places.has(k)) places.set(k, new Map())
    const apps = places.get(k); if (!apps.has(r.data.app)) apps.set(r.data.app, []); apps.get(r.data.app).push(r)
  }
  const sections = [...places].map(([key, apps]) => section(key, apps, problems))
  sections.sort((a, b) => Object.keys(b.apps).length - Object.keys(a.apps).length || a.label.localeCompare(b.label))
  return { schema: 1, places: sections, problems }
}

function section(key, apps, problems) {
  const used = {}
  for (const [app, all] of apps) {
    const mode = MODES.find((m) => all.some((r) => r.data.mode === m)), version = all.filter((r) => r.data.mode === mode).at(-1).data.framework
    const keep = all.filter((r) => r.data.mode === mode && r.data.framework === version)
    for (const r of all) if (!keep.includes(r)) problems.push({ run: r.who, level: 'warning', text: `Not used: there is a ${mode} run with ${version} from the same device.` })
    used[app] = keep
  }
  const names = [...ORDER.filter((a) => used[a])], one = used[names[0]][0], rate = Math.max(0, ...names.flatMap((a) => used[a].map((r) => r.data.screen?.hz || 0))) || null, own = Object.fromEntries(names.map((a) => [a, used[a].at(-1).data.screen?.hz || null]))
  const place = {
    key, platform: one.data.platform, os: osOf(one.data), device: one.data.device, simulator: one.data.simulator, machine: one.extra?.machine ?? null,
    label: placeName(names.flatMap((a) => used[a])),
    apps: Object.fromEntries(names.map((a) => { const r = used[a].at(-1), d = r.data; return [a, { framework: d.framework, mode: d.mode, device: d.device, hz: own[a] ?? rate, hz_from: own[a] ? 'app' : rate ? 'others' : null, gpu: r.extra?.gpu ?? null, runs: used[a].map((x) => ({ run: x.data.run, started: x.data.started, done: x.data.done === true, tests: x.data.tests.filter((t) => !variantOf(t?.id ?? '')).length })) }] })),
    tests: {},
  }
  for (const def of tests) {
    const cells = {}
    for (const a of names) { const c = cell(def, def.id, used[a], own[a] ?? rate); if (c) cells[a] = c }
    const variants = {}
    for (const a of names) for (const v of new Set(used[a].flatMap((r) => r.data.tests.flatMap((t) => (defOf(t?.id) === def ? variantOf(t.id) || [] : []))))) { const c = cell(def, `${def.id}@${v}`, used[a], own[a] ?? rate); if (c) (variants[v] ??= {})[a] = c }
    if (Object.keys(cells).length || Object.keys(variants).length) place.tests[def.id] = { ...judge(def, cells, place), variants }
  }
  for (const a of names) for (const r of used[a]) for (const id of new Set((r.extra?.shots ?? []).map((s) => s.test))) if (![...r.data.tests, ...(r.extra.runner ?? [])].some((t) => t?.id === id)) problems.push({ run: r.who, level: 'warning', text: `There are pictures of ${id} but no result, so they may not be shown.` })
  place.score = score(place); place.words = words(place)
  return place
}

function cell(def, id, runs, hz) {
  const got = runs.flatMap((r) => {
    if (r.v.bad.has(id)) return []
    const t = (r.extra?.runner ?? []).findLast((t) => t.id === id) ?? r.data.tests.findLast((t) => t?.id === id)
    return t && STATUS.includes(t.status) ? [{ t, r }] : []
  })
  if (!got.length) return null
  const real = got.filter((g) => g.t.status !== 'skip'), last = (real.length ? real : got).at(-1), same = got.filter((g) => g.t.status === last.t.status && g.t.how === last.t.how && g.t.frame_source === last.t.frame_source)
  const c = { status: last.t.status, how: last.t.how ?? null, reason: last.t.reason || '', notes: last.t.notes || '', runs: (real.length ? real : got).length, agree: got.filter((g) => g.t.status === last.t.status).length, metrics: {}, frames: {}, extra: {} }
  if (c.status === 'pass' || c.status === 'look') {
    for (const [k, [unit]] of Object.entries(def.metrics)) {
      const count = isCount(def.id, unit), from = count ? same.slice(-1) : same
      const v = from.flatMap((g) => g.t.samples?.[k] ?? (number(g.t.metrics?.[k]) ? [g.t.metrics[k]] : []))
      if (v.length) c.metrics[k] = summarize(v, count)
    }
    const steps = def.frames ? [...new Set([...Object.keys(last.t.frames ?? {}), ...Object.keys(last.t.frames_js ?? {})])] : [], longest = []
    for (const step of steps) {
      const seen = same.map((g) => effectiveFrames(g.t, def, step, hz)).filter(Boolean); if (!seen.length) continue
      const now = seen.at(-1), list = seen.flatMap((x) => x.list), js = seen.flatMap((x) => x.js ?? [])
      c.frames[step] = { ...frameStats(list, hz), seen: seen.reduce((n, x) => n + x.seen, 0), thread: now.thread, chart: thin(now.list), js: js.length ? { fps: fpsOf(js), worst: Math.max(...js) } : null }
      if (FREEZE.has(def.id)) longest.push(...seen.map((x) => Math.max(...x.list)))
      c.source = now.thread === 'only code' ? 'js' : last.t.frame_source
    }
    if (longest.length) { c.freeze = summarize(longest); if (c.frames.all.time < MIN_TIME) Object.assign(c.freeze, { lo: null, hi: null }); c.freeze.time = c.frames.all.time }
    for (const [k, v] of Object.entries(last.t.metrics ?? {})) if (!def.metrics[k] && (number(v) || typeof v === 'string' || typeof v === 'boolean')) c.extra[k] = v
    const m = last.r.extra?.marks?.filter((x) => x.test === id), a = m?.findLast((x) => x.what === 'start'), b = m?.findLast((x) => x.what === 'end')
    if (a?.cpu_s !== undefined && b?.cpu_s >= a.cpu_s && b.t > a.t) c.outside = { cpu: ((b.cpu_s - a.cpu_s) * 1000) / (b.t - a.t), rss_mb: b.rss_mb }
  }
  const seen = got.findLast((g) => g.r.extra?.shots?.some((s) => s.test === id))
  if (seen) { c.shots = seen.r.extra.shots.filter((s) => s.test === id).map(({ phase, src, w, h }) => ({ phase, src, w, h })).sort((a, b) => def.shots.indexOf(a.phase) - def.shots.indexOf(b.phase)); if (seen.r.extra.glass?.[id]) c.glass = seen.r.extra.glass[id] }
  return c
}

/** The numbers of one cell without any ranking, for variants. */
export function plainNumbers(def, c) {
  const out = Object.entries(def.metrics).flatMap(([k, [unit, better]]) => (c.metrics[k] ? [{ key: k, title: titleOf(k), unit, better, ...c.metrics[k] }] : []))
  for (const [s, f] of Object.entries(c.frames)) out.push({ key: `fps@${s}`, title: `frames per second${s === 'all' ? '' : ` at ${s}`}`, unit: 'fps', better: 'more', ...rateOf(f) })
  if (c.freeze) out.push({ key: 'freeze', title: 'longest freeze', unit: 'ms', better: 'less', ...c.freeze })
  return out
}
const rateOf = (f) => ({ n: f.n, value: f.fps, lo: f.fps_lo, hi: f.fps_hi, p95: f.p95, worst: f.worst, dropped: f.dropped, time: f.time, seen: f.seen, thread: f.thread, js: f.js })
const titleOf = (k) => ({ ms: 'time', s: 'time', mb: 'size', ok: 'worked' })[k] ?? k.replace(/_(ms|us|mb|pt)$/, '').replaceAll('_', ' ')

/** The rows of numbers of one test and what they say. */
function judge(def, cells, place) {
  const rows = [], add = (key, title, unit, better, pick, source, smooth) => {
    const values = Object.fromEntries(Object.entries(cells).flatMap(([a, c]) => { const v = pick(c); return v ? [[a, v]] : [] })); if (!Object.keys(values).length) return
    const entries = Object.entries(values).map(([app, v]) => ({ app, ...v, mode: place.apps[app].mode, how: cells[app].how, source: source && frameKind(place.platform, cells[app].source) }))
    rows.push({ key, title, unit, better, values, ...compare(entries, better, { how: howMatters(def.id), smooth }) })
  }
  for (const [k, [unit, better]] of Object.entries(def.metrics)) add(k, titleOf(k), unit, better, (c) => c.metrics[k])
  const limit = (e) => place.apps[e.app].hz, full = (e) => e.lo !== null && limit(e) && e.value >= limit(e) * 0.98
  if (FREEZE.has(def.id)) add('freeze', 'longest freeze', 'ms', 'less', (c) => c.freeze, true, (e) => e.time >= MIN_TIME && limit(e) && refreshes(e.value, limit(e)) === 1)
  if (def.frames) for (const s of def.steps?.map(String) ?? ['all']) {
    const at = s === 'all' ? '' : ` at ${s}`
    add(`fps@${s}`, `frames per second${at}`, 'fps', 'more', (c) => c.frames[s] && rateOf(c.frames[s]), true, full)
    add(`low1@${s}`, `slowest 1 %${at}`, 'fps', 'more', (c) => c.frames[s] && { n: c.frames[s].n, value: c.frames[s].low1, lo: c.frames[s].low1_lo, hi: c.frames[s].low1_hi, time: c.frames[s].time, seen: c.frames[s].seen }, true, full)
  }
  const outcome = {}
  for (const [a, c] of Object.entries(cells)) {
    const v = rows.flatMap((r) => (r.apps[a] ? [r.apps[a].verdict] : [])), told = v.filter((x) => x !== 'smooth')
    outcome[a] = c.glass?.verdict === 'gone' ? 'glass gone'
      : c.status !== 'pass' && !(c.status === 'look' && v.length) ? c.status
      : a === CONTROL ? 'control' : !v.length ? 'pass'
      : !told.length ? 'smooth'
      : v.includes('behind') ? (v.includes('best') ? 'mixed' : 'behind')
      : v.includes('best') ? 'win'
      : told.every((x) => x === 'not comparable') ? 'not comparable'
      : told.every((x) => x === 'alone' || x === 'not comparable') ? 'alone'
      : told.every((x) => x === 'unsure' || x === 'alone' || x === 'not comparable') ? 'unsure' : 'tie'
  }
  return { cells, rows, outcome }
}
// In a browser the page has one thread, so every source counts the same frames there.
const frameKind = (platform, source) => (platform === 'web' ? 'page' : source)

function score(place) {
  const out = {}
  for (const g of Object.keys(groups)) {
    const list = Object.entries(place.tests).filter(([id]) => byId.get(id).group === g); if (!list.length) continue
    out[g] = Object.fromEntries(Object.keys(place.apps).map((a) => {
      const s = { win: 0, tie: 0, smooth: 0, mixed: 0, behind: 0, unsure: 0, unsupported: 0, fail: 0, gone: 0, skip: 0, other: 0, of: tests.filter((t) => t.group === g && t.kind !== 'hand').length }
      for (const [, t] of list) { const o = t.outcome[a]; if (!o) continue; if (o === 'glass gone') s.gone++; else s[s[o] === undefined || o === 'of' ? 'other' : o]++ }
      return [a, s]
    }))
  }
  return out
}

const join = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`)
const times = (n) => `${n} ${n === 1 ? 'test' : 'tests'}`
function words(place) {
  const apps = Object.keys(place.apps), field = apps.filter((a) => a !== CONTROL), out = { notes: [], groups: {} }
  if (place.simulator) out.notes.push('A simulator draws with the graphics chip of a computer. Speed here says little about a real phone. What works and what breaks does carry over better, but check glass on a phone too.')
  const soft = apps.filter((a) => /swiftshader|llvmpipe|software/i.test(place.apps[a].gpu ?? ''))
  if (soft.length) out.notes.push('This browser had no graphics chip and drew everything with the processor. Numbers for animation, drawing and glass are far below those of a real device.')
  for (const a of apps) if (place.apps[a].mode !== 'release') out.notes.push(`${NAMES[a]} ran as a ${place.apps[a].mode} build, so its speed is not compared with release builds.`)
  if (field.length === 1) out.notes.push(`Only ${NAMES[field[0]]} has results here, so there is nothing to rank it against.${apps.includes(CONTROL) ? ' How it stands against Swift is still shown.' : ''}`)
  const many = apps.filter((a) => place.apps[a].runs.filter((r) => r.tests > 1).length > 1); if (field.length > 1 && many.length < apps.length) out.notes.push('Some apps ran only once. Numbers that are taken once per run need five runs before the report calls a difference.')
  for (const [g, s] of Object.entries(place.score)) {
    const lines = [], wins = field.filter((a) => s[a].win).sort((a, b) => s[b].win - s[a].win)
    if (field.length > 1) {
      if (wins.length) lines.push(`${join(wins.map((a) => `${NAMES[a]} is clearly best in ${times(s[a].win)}`))}.`)
      const late = field.filter((a) => s[a].behind).sort((a, b) => s[b].behind - s[a].behind); if (late.length) lines.push(`${join(late.map((a) => `${NAMES[a]} is clearly behind in ${times(s[a].behind)}`))}.`)
      const ids = Object.entries(place.tests).filter(([id]) => byId.get(id).group === g)
      const level = ids.filter(([, t]) => field.filter((a) => t.outcome[a] === 'tie').length > 1 && !field.some((a) => ['win', 'mixed'].includes(t.outcome[a]))).length
      if (level) lines.push(`No clear best in ${times(level)}.`)
      const smooth = ids.filter(([, t]) => field.some((a) => t.outcome[a] === 'smooth')).length; if (smooth) lines.push(`All smooth in ${times(smooth)}: as fast as the screen can show, so nobody wins.`)
      const unsure = ids.filter(([, t]) => field.some((a) => t.outcome[a] === 'unsure')).length; if (unsure) lines.push(`Too few rounds to tell in ${times(unsure)}.`)
    }
    // With a single framework there is no ranking, but the distance to the control is worth a sentence.
    if (field.length === 1 && apps.includes(CONTROL)) for (const [better, word] of [[false, 'worse'], [true, 'better']]) {
      const hits = Object.entries(place.tests).filter(([id]) => byId.get(id).group === g).map(([id, t]) => [byId.get(id).title, Math.max(...t.rows.map((r) => r.apps[field[0]]?.versus).filter((x) => x && (better ? x < 1 : x > 1)).map((x) => (better ? 1 / x : x)))]).filter(([, x]) => x > 1).sort((a, b) => b[1] - a[1])
      if (hits.length) lines.push(`${NAMES[field[0]]} is clearly ${word} than Swift in at least one number in ${times(hits.length)}${hits.length > 1 ? ', most of all in' : ':'} “${hits[0][0]}”.`)
    }
    for (const a of apps) {
      const pick = (o) => Object.entries(place.tests).filter(([id, t]) => byId.get(id).group === g && t.outcome[a] === o).map(([id]) => byId.get(id).title)
      for (const [o, text] of [['glass gone', 'The glass disappeared in'], ['fail', 'failed'], ['unsupported', 'can’t do']]) {
        const l = pick(o); if (!l.length) continue
        const list = l.length > 4 ? `${times(l.length)}` : l.map((t) => `“${t}”`).join(', ')
        lines.push(o === 'glass gone' ? `${text} ${NAMES[a]}: ${list}.` : `${NAMES[a]} ${text} ${list}.`)
      }
    }
    out.groups[g] = lines.length ? lines.join(' ') : 'Nothing stands out in the numbers.'
  }
  return out
}

export function toCsv(summary) {
  const cols = ['place', 'test', 'variant', 'app', 'framework', 'mode', 'status', 'how', 'number', 'unit', 'better', 'n', 'value', 'low95', 'high95', 'mean', 'sd', 'p5', 'p95', 'worst', 'dropped', 'thread', 'noisy', 'ratio_to_best', 'verdict', 'reason']
  const q = (v) => { const s = v === null || v === undefined ? '' : number(v) ? String(+v.toPrecision(6)) : String(v); return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s }
  const lines = [cols.join(',')]
  for (const p of summary.places) for (const [id, t] of Object.entries(p.tests)) for (const [a, c] of Object.entries(t.cells)) {
    const head = { place: p.label, test: id, app: a, framework: p.apps[a].framework, mode: p.apps[a].mode, status: c.status, how: c.how }
    const rows = t.rows.filter((r) => r.values[a])
    if (!rows.length) lines.push(cols.map((k) => q({ ...head, verdict: t.outcome[a], reason: c.reason }[k])).join(','))
    for (const r of rows) { const v = r.values[a]; lines.push(cols.map((k) => q({ ...head, number: r.key, unit: r.unit, better: r.better, n: v.seen ?? v.n, noisy: v.noisy ? 'noisy' : '', thread: v.thread, value: v.value, low95: v.lo, high95: v.hi, mean: v.mean, sd: v.sd, p5: v.p5, p95: v.p95, worst: v.worst, dropped: v.dropped, ratio_to_best: r.apps[a].ratio, verdict: r.apps[a].verdict, reason: r.apps[a].reason }[k])).join(',')) }
  }
  for (const p of summary.places) for (const [id, t] of Object.entries(p.tests)) for (const [variant, cells] of Object.entries(t.variants ?? {})) for (const [a, c] of Object.entries(cells)) {
    const head = { place: p.label, test: id, variant, app: a, framework: p.apps[a].framework, mode: p.apps[a].mode, status: c.status, how: c.how, verdict: c.glass?.verdict === 'gone' ? 'glass gone' : 'not ranked', reason: c.reason }
    const rows = plainNumbers(byId.get(id), c); for (const r of rows.length ? rows : [{}]) lines.push(cols.map((k) => q({ ...head, number: r.key, unit: r.unit, better: r.better, n: r.seen ?? r.n, noisy: r.noisy ? 'noisy' : '', thread: r.thread, value: r.value, low95: r.lo, high95: r.hi, p95: r.p95, worst: r.worst, dropped: r.dropped }[k])).join(','))
  }
  return lines.join('\n') + '\n'
}
export { tests, groups, byId }
