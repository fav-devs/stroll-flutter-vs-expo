import { primes } from './sums';

let worker: Worker | undefined;
/** Counts primes in a Web Worker. */
export async function away(): Promise<number> {
  worker ??= new Worker(URL.createObjectURL(new Blob([`const f=${String(primes)};onmessage=()=>postMessage(f())`], { type: 'text/javascript' })));
  const w = worker;
  return new Promise((done, bad) => { w.onmessage = (e) => done(e.data as number); w.onerror = (e) => bad(new Error(e.message)); w.postMessage(0); });
}
