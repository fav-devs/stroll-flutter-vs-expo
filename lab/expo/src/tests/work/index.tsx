import type { ComponentType } from 'react';
import { v, web } from '../../core/facts';
import type { Defs } from '../../core/model';
import { generator, numbers } from '../../core/random';
import { useScript, type T } from '../../core/T';
import { Center, Txt } from '../../core/ui';
import { Spinner } from '../motion/Spinner';
import { away } from './away';
import { about, aboutAsked, asked, cheapest } from './bridge';
import { lastOfProduct, matrices, multiply, primes } from './sums';

const ROUNDS = 5;
async function rounds(t: T, work: () => void) {
  for (let i = 0; i < ROUNDS; i++) {
    await t.rest();
    const start = performance.now();
    work();
    t.sample('ms', performance.now() - start);
  }
}
const same = (got: unknown, want: unknown) => { if (got !== want) throw new Error(`the answer is ${String(got)}, not ${String(want)}`); };

async function sieve(t: T) {
  await rounds(t, () => same(primes(), 148933));
  if (web) return;
  await t.second('worklet', 'library', elsewhere, async () => {
    for (let i = 0; i < ROUNDS; i++) { await t.rest(); const start = performance.now(); same(await away(), 148933); t.sample('ms', performance.now() - start); }
  });
}
async function sort(t: T) {
  const list = numbers(200000);
  for (let i = 0; i < ROUNDS; i++) {
    const copy = list.slice();
    await t.rest();
    const start = performance.now();
    copy.sort((a, b) => a - b);
    t.sample('ms', performance.now() - start);
    for (let k = 1; k < copy.length; k++) if (copy[k - 1] > copy[k]) throw new Error('not in order');
  }
}
async function matrix(t: T) {
  const { a, b } = matrices(), want = lastOfProduct();
  await rounds(t, () => { const c = multiply(a, b), got = c[c.length - 1]; if (Math.abs(got - want) > 1e-6 * Math.abs(want)) same(got, want); });
}
async function text(t: T) {
  const next = generator(), words = Array.from({ length: 50000 }, () => `w${next() % 5000}`);
  let distinct = 0;
  await rounds(t, () => {
    const counts = new Map<string, number>(), parts = words.join(' ').split(' ');
    for (const w of parts) counts.set(w, (counts.get(w) ?? 0) + 1);
    same(parts.length, 50000);
    distinct = counts.size;
  });
  t.note(`${distinct} distinct words`);
}
async function bridge(t: T) {
  for (let i = 0; i < ROUNDS; i++) {
    await t.rest();
    const start = performance.now();
    for (let k = 0; k < 1000; k++) cheapest();
    t.sample('each_us', performance.now() - start);
  }
  if (!asked) return;
  const start = performance.now();
  for (let k = 0; k < 1000; k++) await asked();
  t.note(`${aboutAsked}: ${(performance.now() - start).toFixed(1)} µs each`);
}
const page = (script: (t: T) => Promise<void>): ComponentType => function Sum() { useScript(script); return <Center><Txt dim>Working…</Txt></Center>; };
function Away() {
  useScript(async (t) => {
    await t.sleep(300);
    let stop = false;
    const work = (async () => { for (let i = 0; i < 10 && !stop; i++) { const start = performance.now(); same(await away(), 148933); t.sample('ms', performance.now() - start); } })();
    try { await Promise.all([t.play(3000), work]); } finally { stop = true; }
  });
  return <Spinner>Primes are counted on another thread.</Spinner>;
}

const hermes = (globalThis as { HermesInternal?: { getRuntimeProperties?: () => Record<string, unknown> } }).HermesInternal?.getRuntimeProperties?.();
// A function that was compiled ahead has no source to show.
const compiled = /\[bytecode\]/.test(String(lastOfProduct));
const engine = web ? 'JavaScript in the browser'
  : `TypeScript in Hermes ${String(hermes?.['OSS Release Version'] ?? '')} (${String(hermes?.Build ?? 'unknown build')}, ${compiled ? 'compiled to bytecode ahead' : 'from source'}), on the JavaScript thread of React Native ${v('react-native').split(' ')[1]}`;
const elsewhere = `createWorkletRuntime of ${v('react-native-worklets')}: Hermes on a thread of its own. The time there and back is in it`;
const def = (script: (t: T) => Promise<void>, notes = engine): Defs[string] => ({ how: 'none', Page: page(script), notes });
export const work: Defs = {
  'work.primes': def(sieve),
  'work.sort': def(sort, `${engine}. Array.sort with a comparing function`),
  'work.matrix': def(matrix, `${engine}. Float64Array`),
  'work.text': def(text),
  'work.bridge': { how: 'system', Page: page(bridge), notes: about },
  'work.away': { how: web ? 'system' : 'library', Page: Away, notes: web ? 'A Web Worker' : elsewhere },
};
