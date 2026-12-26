import { createContext, use, useEffect, useEffectEvent } from 'react';
import { Dimensions, PixelRatio } from 'react-native';
import { makeMutable, type SharedValue } from 'react-native-reanimated';
import { log, server, shot } from './collector';
import { web } from './facts';
import type { Def, Entry, How, Status, TestResult } from './model';
import type { ViewRef } from './ui';
import { frames, sleep, within } from './wait';

/** Thrown to end a test early with a status other than `fail`. */
export class Stop extends Error {
  constructor(readonly status: Status, reason: string) { super(reason); }
}

export interface Recorder { start: (ms: number, done: (gaps: number[]) => void) => void }

/** Everything one test page needs: the clock, the frame recorder, the camera and the notebook. */
export class T {
  metrics: Record<string, number> = {};
  samples: Record<string, number[]> = {};
  frames: Record<string, number[]> = {};
  framesJs: Record<string, number[]> = {};
  notes: string[];
  /** The name of the second way that runs now. */
  variant = '';
  how: How;
  /** Seconds since `play` began. Pages draw themselves from this, so a motion can be held still for a picture. */
  readonly clock: SharedValue<number> = makeMutable(0);
  area: ViewRef | null = null;
  recorder: Recorder | null = null;
  finish: (status: Status, reason?: string) => void = () => {};
  /** Saves the result of the first way while a second one still follows. */
  save: (next: string) => Promise<void> = async () => {};
  alive = true;

  constructor(readonly entry: Entry, def: Def, readonly auto: boolean, readonly run: string, readonly relaunched: boolean) {
    this.how = def.how;
    this.notes = def.notes ? [def.notes] : [];
  }

  get id() { return this.variant ? `${this.entry.id}@${this.variant}` : this.entry.id; }
  /** The status of a test that ran to its end. */
  get good(): Status { return this.entry.kind === 'look' ? 'look' : 'pass'; }

  /** How the way that runs now ended, once it has. */
  outcome: [Status, string] | null = null;
  get ended(): [Status, string] { return this.outcome ?? [this.good, '']; }

  /** Does the same test in another way, as an entry of its own. The result so far is saved before, and a failure here costs only this way. */
  second = async (name: string, how: How, notes: string, script: () => Promise<void>) => {
    if (!this.alive) return;
    // An error while the last result travels already belongs to the new way.
    const saved = this.save(name);
    this.variant = name; this.how = how; this.notes = [notes]; this.outcome = null;
    this.metrics = {}; this.samples = {}; this.frames = {}; this.framesJs = {};
    await saved;
    try { await script(); } catch (e) { this.outcome = told(e); }
  };

  get server() { return server(); }
  sleep = sleep;
  note = (text: string) => { this.notes.push(text); };
  metric = (name: string, value: number) => { this.metrics[name] = value; };
  sample = (name: string, value: number) => { (this.samples[name] ??= []).push(value); };
  log = log;
  unsupported = (reason: string): never => { throw new Stop('unsupported', reason); };
  skip = (reason: string): never => { throw new Stop('skip', reason); };

  /** Runs the clock for `ms` and keeps the frame times, without the first 300 ms. */
  play = async (ms: number, step = 'all') => {
    const recorder = this.recorder;
    if (!recorder) throw new Error('the page has no recorder');
    const js: number[] = [];
    let on = true, last = 0;
    if (!web) {
      const tick = (at: number) => { if (last) js.push(at - last); last = at; if (on) requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    }
    const gaps = await within(ms * 5 + 15000, new Promise<number[]>((done) => recorder.start(ms, done)), 'the motion').finally(() => { on = false; });
    this.frames[step] = settled(gaps);
    if (!web) this.framesJs[step] = settled(js);
  };

  /** Puts the clock at a moment and leaves it there. */
  hold = async (seconds: number) => { this.clock.value = seconds; await this.rest(); };

  /** Until what was set is on the screen. */
  rest = async (ms = 120) => { await frames(2); await sleep(ms); };

  /** `now` is for a motion that can't be held: it saves the wait for the screen. */
  shot = async (phase: string, where: 'area' | 'window' | ViewRef | null = 'area', now = false) => {
    if (!server()) return;
    if (!now) await this.rest();
    const { width, height } = Dimensions.get('window');
    const view = where === 'area' ? this.area : where === 'window' ? null : where;
    const rect = view ? await box(view) : [0, 0, width, height];
    await shot({ run: this.run, test: this.entry.id, phase: this.variant ? `${phase}@${this.variant}` : phase, rect, dpr: PixelRatio.get() });
  };

  result(status: Status, reason: string, ms: number): TestResult {
    // What a page shows by hand where the real thing is missing must never look like a result.
    if (status === 'unsupported') return { id: this.id, status, how: 'none', ms: Math.round(ms), reason, notes: this.notes.join('. '), metrics: {}, samples: {}, frames: {}, frame_source: '' };
    const filled = Object.keys(this.frames).length > 0;
    return {
      id: this.id, status, how: this.how, ms: Math.round(ms), reason, notes: this.notes.join('. '),
      metrics: { ...this.metrics }, samples: { ...this.samples }, frames: { ...this.frames },
      frame_source: filled ? (web ? 'raf' : 'ui') : '', ...(filled && !web && { frames_js: { ...this.framesJs } }),
      // Reanimated, Skia and UIKit all move things without the JavaScript thread. A browser has only that one.
      ...(filled && { animated_by: web ? 'code' : 'system' }),
    };
  }
}

const told = (e: unknown): [Status, string] => (e instanceof Stop ? [e.status, e.message] : ['fail', e instanceof Error ? `${e.name}: ${e.message}` : String(e)]);

const box = (view: ViewRef) => new Promise<number[]>((done) => view.measureInWindow((x, y, w, h) => done([x, y, w, h])));

function settled(gaps: number[]): number[] {
  let at = 0;
  return gaps.filter((g) => { const keep = at >= 300; at += g; return keep; }).map((g) => Math.round(g * 1000) / 1000);
}

export const TContext = createContext<T | null>(null);
export function useT(): T {
  const t = use(TContext);
  if (!t) throw new Error('outside a test page');
  return t;
}

/** The test itself: runs once when the page is up. It passes when it returns, and fails when it throws. */
export function useScript(script: (t: T) => Promise<unknown> | void) {
  const t = useT();
  const go = useEffectEvent(async () => {
    try {
      await sleep(t.auto ? 250 : 650);
      if (!t.alive) return;
      await script(t);
      t.finish(...t.ended);
    } catch (e) { t.finish(...told(e)); }
  });
  useEffect(() => { void go(); }, []);
}
