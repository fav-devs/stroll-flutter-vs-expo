import { router } from 'expo-router';
import { useSyncExternalStore } from 'react';
import { connect, log, mark, plan, results, type Plan } from './collector';
import { newRun, web } from './facts';
import { loadAddress, saveAddress, savedRuns, saveRun } from './keep';
import { byId, entries, type Entry, type Run, type Status, type TestResult } from './model';
import { frame, within } from './wait';

interface State { run: Run; address: string; online: boolean; current: string | null; auto: boolean; saved: number; badges: Record<string, Status> }

// Read before the router changes the address.
const search = web ? window.location.search : '';

function startAddress(): string {
  if (!web) return loadAddress() || 'http://127.0.0.1:8790';
  const { origin, pathname } = window.location;
  return new URLSearchParams(search).get('server') || loadAddress() || (/^\/app\/[a-z0-9-]+\//.test(pathname) ? origin : '');
}

let state: State = { run: newRun(), address: startAddress(), online: false, current: null, auto: false, saved: 0, badges: {} };
const listeners = new Set<() => void>();
export const get = () => state;
export function set(change: Partial<State>) { state = { ...state, ...change }; listeners.forEach((l) => l()); }
export function useLab(): State { return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, get, get); }

function remember() {
  const badges: Record<string, Status> = {};
  let saved = 0;
  for (const run of savedRuns()) for (const t of run.tests) { badges[t.id] = t.status; saved++; }
  set({ badges, saved });
}

/** The screen's rate, from the shortest usual gap between idle frames. */
async function rate(): Promise<number> {
  const gaps: number[] = [];
  let last = await frame();
  for (let i = 0; i < 40; i++) { const at = await frame(); gaps.push(at - last); last = at; }
  gaps.sort((a, b) => a - b);
  return Math.round(1000 / gaps[20]);
}

let current: Plan = {};
export const relaunched = () => !!current.relaunch;

/** Called at the first drawn frame. */
export async function begin() {
  const online = await connect(state.address, state.run.run);
  set({ online });
  remember();
  const hz = await rate();
  set({ run: { ...state.run, screen: { ...state.run.screen, hz } } });
  if (online) current = await plan();
  if (current.auto) await runAll(pick(current));
  else if (web) {
    const open = new URLSearchParams(search).get('open');
    if (open) router.push(`/test/${open}`);
  }
}

export async function setAddress(address: string) {
  saveAddress(address);
  set({ address, online: await connect(address, state.run.run) });
}

const pick = (p: Plan) => {
  const has = (list: string[] | undefined, e: Entry) => !!list && (list.includes(e.id) || list.includes(e.group));
  return entries.filter((e) => (p.only?.length ? has(p.only, e) : true) && !has(p.skip, e)).map((e) => e.id);
};

let arrived: ((r: TestResult) => void) | null = null;
/** The entry that a sudden error belongs to: the test, or its next way once the result before is saved. */
let doing: string | null = null;
/** A page hands its result over here, by hand or in a run. `next` names another way that still follows. */
export async function keep(result: TestResult, next?: string) {
  const [id, variant] = result.id.split('@');
  const run = { ...state.run, tests: [...state.run.tests.filter((t) => t.id !== result.id && (variant || !t.id.startsWith(`${id}@`))), result] };
  set({ run, badges: { ...state.badges, [result.id]: result.status }, saved: state.saved + 1 });
  try { saveRun(run); } catch (e) { log(`could not save the run: ${e}`); }
  if (next && state.current === id) doing = `${id}@${next}`;
  await results(run);
  if (!next && state.current === id) arrived?.(result);
}

const blank = (id: string, status: Status, reason: string): TestResult => (
  { id, status, how: 'none', ms: 0, reason, notes: '', metrics: {}, samples: {}, frames: {}, frame_source: '' });

/** Fails the test that runs now, for errors that reach nobody else. */
export function blame(e: unknown) {
  const text = e instanceof Error ? e.message : String(e);
  log(`uncaught in ${doing ?? 'the menu'}: ${e instanceof Error ? e.stack ?? text : text}`);
  if (state.auto && doing) arrived?.(blank(doing, 'fail', `uncaught: ${text}`));
}

let stopped = false;
export const stop = () => { stopped = true; };

export async function runAll(ids: string[]) {
  if (state.auto) return;
  stopped = false;
  set({ auto: true, current: null });
  router.push('/auto');
  for (const id of ids) {
    if (stopped) break;
    const e = byId[id];
    if (!e || e.by === 'runner') continue;
    if (e.kind === 'hand') { await keep(blank(id, 'skip', 'needs a person and a real phone')); continue; }
    await mark(state.run.run, id, 'start');
    const result = new Promise<TestResult>((done) => { arrived = done; });
    doing = id;
    set({ current: id });
    const r = await within(120000, result, id).catch((x: Error) => blank(doing ?? id, 'fail', x.message));
    arrived = null; doing = null;
    if (!state.run.tests.includes(r)) await keep(r);
    await mark(state.run.run, id, 'end');
    router.dismissTo('/auto');
  }
  const run = { ...state.run, done: true };
  set({ current: null, auto: false, run });
  try { saveRun(run); } catch (e) { log(`could not save the run: ${e}`); }
  await results(run);
  router.dismissTo('/');
}
