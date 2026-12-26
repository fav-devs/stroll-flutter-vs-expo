import { Spinner } from './motion/Spinner';
import { server } from '../core/collector';
import { v, web } from '../core/facts';
import type { Defs } from '../core/model';
import { useScript, type T } from '../core/T';
import { Center, Txt } from '../core/ui';
import { say, within } from '../core/wait';
import type { ComponentType } from 'react';

interface Person { id: number; name: string; email: string; active: boolean; score: number; age: number; created: Date; tags: string[]; place: { city: string; lat: number; lng: number }; note: string | null }

function need(ok: boolean, what: string): asserts ok { if (!ok) throw new Error(`the answer has a wrong ${what}`); }
/** Checks every field of every person, as a typed language does, and makes a real date. */
function people(text: string): Person[] {
  const items = (JSON.parse(text) as { items: Record<string, unknown>[] }).items;
  need(Array.isArray(items), 'list');
  return items.map((o) => {
    const { id, name, email, active, score, age, created, tags, note } = o, place = o.place as Record<string, unknown>;
    need(typeof id === 'number', 'id'); need(typeof name === 'string', 'name'); need(typeof email === 'string', 'email'); need(typeof active === 'boolean', 'active');
    need(typeof score === 'number', 'score'); need(typeof age === 'number', 'age'); need(typeof created === 'string', 'date'); need(Array.isArray(tags) && tags.every((x) => typeof x === 'string'), 'tag');
    need(note === null || typeof note === 'string', 'note'); need(!!place && typeof place.city === 'string' && typeof place.lat === 'number' && typeof place.lng === 'number', 'place');
    return { id, name, email, active, score, age, created: new Date(created), tags: tags as string[], place: { city: place.city, lat: place.lat, lng: place.lng }, note };
  });
}
const get = async (path: string) => {
  const answer = await fetch(server() + path);
  if (!answer.ok) throw new Error(`${path} answered ${answer.status}`);
  return answer;
};

async function small(t: T) {
  for (let i = 0; i < 50; i++) {
    const start = performance.now();
    const list = people(await (await get('/net/json?n=1')).text());
    t.sample('each_ms', performance.now() - start);
    if (list.length !== 1) throw new Error('one item was asked for');
  }
}
async function many(t: T) {
  const start = performance.now();
  const lists = await Promise.all(Array.from({ length: 40 }, async () => people(await (await get('/net/json?n=20')).text())));
  t.metric('all_ms', performance.now() - start);
  if (lists.some((l) => l.length !== 20)) throw new Error('an answer has not 20 items');
}
async function big(t: T, rounds = 5, saves = true) {
  for (let i = 0; i < rounds; i++) {
    const start = performance.now();
    const text = await (await get('/net/json?n=20000')).text();
    const read = performance.now(), list = people(text), end = performance.now();
    if (list.length !== 20000) throw new Error(`${list.length} items, not 20000`);
    if (saves) { t.sample('text_ms', read - start); t.sample('parse_ms', end - read); }
    await t.sleep(100);
  }
}
async function up(t: T) {
  const body = new Uint8Array(5 * 1024 * 1024);
  for (let i = 0; i < body.length; i++) body[i] = i * 31;
  for (let i = 0; i < 3; i++) {
    const start = performance.now();
    const answer = await fetch(`${server()}/net/upload`, { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } });
    const got = await answer.json() as { bytes: number };
    t.sample('up_ms', performance.now() - start);
    if (got.bytes !== body.length) throw new Error(`${got.bytes} bytes arrived, not ${body.length}`);
  }
}
async function stop(t: T) {
  const aborted = async () => (await (await get('/net/aborted')).json() as { count: number }).count;
  const before = await aborted(), cut = new AbortController();
  let heard = false, error = '';
  const call = fetch(`${server()}/net/delay?ms=5000`, { signal: cut.signal }).then(async (r) => { await r.text(); heard = true; }, (e) => { error = say(e); });
  await t.sleep(100);
  cut.abort();
  await within(3000, call, 'the cancelled call');
  let after = await aborted();
  for (let i = 0; i < 10 && after <= before; i++) { await t.sleep(100); after = await aborted(); }
  t.metric('stopped', !heard && error !== '' && after > before ? 1 : 0);
  t.note(`The app heard: ${heard ? 'an answer' : error}. The server counted ${after - before} cut calls`);
}
async function errors(t: T) {
  const told: string[] = [], tell = (name: string, good: boolean, word: string) => { told.push(`${name}: ${word}`); if (good) handled++; };
  let handled = 0;
  for (const code of [404, 500]) {
    try { const r = await within(5000, fetch(`${server()}/net/status?code=${code}`), String(code)); tell(String(code), !r.ok && r.status === code, `status ${r.status}`); } catch (e) { tell(String(code), false, say(e)); }
  }
  const dead = new URL(server()!); dead.port = '47999'; dead.pathname = '/';
  try { await within(8000, fetch(dead.href), 'the dead port'); tell('dead port', false, 'an answer'); } catch (e) { tell('dead port', !say(e).includes('took longer'), say(e)); }
  const cut = new AbortController(), timer = setTimeout(() => cut.abort(), 1000), start = performance.now();
  try { await within(4000, fetch(`${server()}/net/delay?ms=5000`, { signal: cut.signal }), 'the timeout'); tell('timeout', false, 'an answer'); } catch (e) { tell('timeout', performance.now() - start < 2000, say(e)); }
  clearTimeout(timer);
  try { await (await fetch(`${server()}/net/broken`)).json(); tell('broken JSON', false, 'read as if it were whole'); } catch (e) { tell('broken JSON', true, say(e)); }
  t.metric('handled', handled);
  t.note(told.join('. '));
}
async function socket(t: T) {
  const ws = new WebSocket(`${server()!.replace(/^http/, 'ws')}/net/ws`);
  let answer: (text: string) => void = () => {}, broken: (e: Error) => void = () => {};
  ws.onmessage = (e) => answer(String(e.data));
  try {
    await within(5000, new Promise<void>((done, bad) => { ws.onopen = () => done(); ws.onerror = () => { bad(new Error('the socket broke')); broken(new Error('the socket broke')); }; }), 'opening');
    for (let i = 0; i < 200; i++) {
      const start = performance.now();
      const back = new Promise<string>((done, bad) => { answer = done; broken = bad; });
      ws.send(`echo ${i}`);
      if (await within(3000, back, 'an echo') !== `echo ${i}`) throw new Error('a wrong echo');
      t.sample('echo_ms', performance.now() - start);
    }
  } finally { ws.close(); }
}
async function stream(t: T) {
  const start = performance.now(), answer = await get('/net/stream');
  if (!answer.body) throw new Error('the answer has no body to read from');
  const reader = answer.body.getReader(), text = new TextDecoder();
  let rest = '', all = 0, groups = 0, last = -Infinity;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const now = performance.now();
    if (last === -Infinity) t.metric('first_ms', now - start);
    rest += text.decode(value, { stream: true });
    const lines = rest.split('\n'); rest = lines.pop()!;
    const whole = lines.filter(Boolean).map((l) => (JSON.parse(l) as { part: number }).part).length;
    if (whole && now - last > 10) groups++;
    if (whole) last = now;
    all += whole;
  }
  if (rest.trim()) all += 1;
  if (all !== 20) throw new Error(`${all} parts, not 20`);
  t.metric('parts', Math.min(20, groups));
  t.note('Parts that came within 10 ms of each other count as one');
}

const page = (script: (t: T) => Promise<unknown>): ComponentType => function Talk() {
  useScript(script);
  return <Center><Txt dim style={{ textAlign: 'center' }}>Talking to {server()?.replace('http://', '')}</Txt></Center>;
};
function Smooth() {
  useScript(async (t) => { await t.sleep(300); let over = false; const work = big(t, 2, false).finally(() => { over = true; }); await t.play(3000); if (!over) t.note('The two answers took longer than the 3 s of motion'); await work; });
  return <Spinner>Two answers of 5 MB are being read.</Spinner>;
}

const how = 'system' as const, notes = web ? 'fetch of the browser' : `The global fetch, which is expo/fetch of ${v('expo')}: URLSession`;
const def = (script: (t: T) => Promise<unknown>, more = notes) => ({ how, needs: 'collector' as const, Page: page(script), notes: more });
export const net: Defs = {
  'net.small': def(small),
  'net.many': def(many, `${notes}. The system decides how many connections it opens to one server`),
  'net.big': def(big, `${notes}. parse_ms is JSON.parse and then a check of every field, with a real Date for each item`),
  'net.smooth': { how, needs: 'collector', Page: Smooth, notes: `${notes}. JSON is read on the JavaScript thread, the square is moved ${web ? 'on the same one' : 'on the UI thread; frames_js shows the JavaScript thread'}` },
  'net.up': def(up),
  'net.stop': def(stop, `${notes}, with an AbortController`),
  'net.errors': def(errors),
  'net.socket': def(socket, web ? 'WebSocket of the browser' : 'The WebSocket of React Native, which is SocketRocket'),
  'net.stream': def(stream, `${notes}, read with body.getReader()`),
};
