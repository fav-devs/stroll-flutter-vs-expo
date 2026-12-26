// MADE-UP runs, only for tests. They say so in every field a reader sees and must never be put into lab/results.
import { tests } from '../../catalogue.mjs'

export function dice(seed) { let s = seed; return () => (s = (s * 48271) % 2147483647) / 2147483647 }

/** speed 1 is the base, 2 takes twice as long. */
export function syntheticRun(app, { speed = 1, seed = 1, mode = 'release', platform = 'ios', device = 'Synthetic Phone', simulator = true, how = 'drawn', hz = 60, only = null, change = {}, started = '2026-01-01T00:00:00Z' } = {}) {
  const roll = dice(seed * 7919 + app.length), jitter = (v) => +(v * (0.97 + roll() * 0.06)).toFixed(3)
  const list = tests.filter((t) => t.by !== 'runner' && t.kind !== 'hand' && (!only || only.includes(t.id))).map((def) => {
    const t = { id: def.id, status: def.kind === 'look' ? 'look' : 'pass', how, ms: 1000, reason: '', notes: 'synthetic', metrics: {}, samples: {} }
    for (const [k, [unit, better]] of Object.entries(def.metrics)) {
      if (['', '×'].includes(unit)) t.metrics[k] = 1; else if (unit.startsWith('of ')) t.metrics[k] = +unit.slice(3); else if (unit === 'MP') t.metrics[k] = 12
      else t.samples[k] = Array.from({ length: 10 }, () => jitter(better === 'less' ? 20 * speed : 20 / speed))
    }
    if (def.frames) {
      t.frame_source = platform === 'web' ? 'raf' : 'ui'; t.frames = {}
      for (const s of def.steps?.map(String) ?? ['all']) t.frames[s] = Array.from({ length: 180 }, () => +((1000 / hz) * (roll() < 0.04 * (speed - 0.8) * 5 ? 2 + Math.floor(roll() * 2) : 1) + roll() * 0.2 - 0.1).toFixed(2))
    }
    return { ...t, ...change[def.id] }
  })
  return { schema: 1, app, run: `${app}-synthetic-${seed}`, framework: `Synthetic ${app}`, mode, platform, os: '0.0', device, simulator, screen: { width: 402, height: 874, dpr: 3, hz }, started, done: true, tests: list }
}
