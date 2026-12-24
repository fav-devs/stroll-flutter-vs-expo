// State and motion. Discrete state lives in a tiny store; everything that
// moves is a shared value, and positions are worklets that read them.
import { useSyncExternalStore } from 'react';
import { makeMutable, SharedValue, withDelay, withSequence, withSpring, withTiming, Easing } from 'react-native-reanimated';
import { book, Pin } from './art';

type N = SharedValue<number>;
const sv = (n: number): N => makeMutable(n);
const many = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => sv(f(i)));

/** Spring to a target; k = stiffness, c = damping, wait in seconds. */
export const go = (s: N, to: number, k = 170, c = 22, wait = 0, velocity?: number) => {
  const a = withSpring(to, velocity === undefined ? { stiffness: k, damping: c, mass: 1 } : { stiffness: k, damping: c, mass: 1, velocity });
  s.value = wait > 0 ? withDelay(wait * 1000, a) : a;
};

export type Pose = { x: number; y: number; size: number; rz: number; ry: number; op: number; z: number };
export const pose = (x: number, y: number, size: number, o: Partial<Pose> = {}): Pose => {
  'worklet';
  return { x, y, size, rz: o.rz ?? 0, ry: o.ry ?? 0, op: o.op ?? 1, z: o.z ?? 0 };
};
export const lerp = (a: number, b: number, t: number) => { 'worklet'; return a + (b - a) * t; };
export const c01 = (v: number) => { 'worklet'; return Math.min(1, Math.max(0, v)); };
export const mix = (a: Pose, b: Pose, t: number): Pose => {
  'worklet';
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), size: lerp(a.size, b.size, t), rz: lerp(a.rz, b.rz, t), ry: lerp(a.ry, b.ry, t), op: lerp(a.op, b.op, c01(t)), z: lerp(a.z, b.z, t) };
};
const ease = (t: number) => { 'worklet'; return 0.5 - Math.cos(Math.PI * t) / 2; };

export const people = [
  { id: 'mina', name: 'Mina', km: [4.2, 31.0, 214], color: '#FF9C92', pale: '#F9C9C6', num: '#E77B73', map: [305, 598], eta: '5 min', row: 614, last: 'Half an hour away from my screen.', time: '5 min' },
  { id: 'priya', name: 'Priya', km: [9.8, 52.4, 402], color: '#FF4D94', pale: '#FBC1DA', num: '#F56BA5', map: [212, 233], eta: '7 min', row: 754, last: 'New round here. Show me about?', time: '7 min' },
  { id: 'you', name: 'You', km: [11.6, 38.2, 455], color: '#C2EF45', pale: '#DFF5A6', num: '#7FA511', map: [178, 500], eta: '', row: 0, last: '', time: '' },
  { id: 'callum', name: 'Callum', km: [12.0, 40.9, 388], color: '#FF8A57', pale: '#FBC9AE', num: '#F58145', map: [87, 493], eta: '2 min', row: 270, last: 'Come and find me.', time: 'Now' },
  { id: 'marcus', name: 'Marcus', km: [13.1, 60.3, 512], color: '#5BBB93', pale: '#B5DCC9', num: '#47A07B', map: [110, 333], eta: '6 min', row: 493, last: 'Behaving itself. Don’t tell it I said …', time: '8:40' },
  { id: 'tola', name: 'Tola', km: [16.2, 57.7, 640], color: '#F9B34C', pale: '#FBD595', num: '#D98F22', map: [269, 365], eta: '6 min', row: 684, last: 'Two laps of the lake, then coffee.', time: '6 min' },
  { id: 'leo', name: 'Leo', km: [18.9, 88.0, 731], color: '#35BDED', pale: '#9ADDF6', num: '#1597C9', map: [55, 610], eta: '6 min', row: 419, last: 'You: Show-off', time: '9:12' },
  { id: 'joan', name: 'Joan', km: [21.4, 79.5, 903], color: '#B9A5FA', pale: '#D9CDFC', num: '#8C70E8', map: [176, 696], eta: '', row: 345, last: 'Same again today?', time: '9:36' },
];
export const YOU = 2, CALLUM = 3;
const MAP = people.map((p) => p.map), ROW = people.map((p) => p.row);
/** RANK[period][person]: 0 = last … 7 = first */
export const RANK = [0, 1, 2].map((p) => people.map((a) => people.filter((q) => q.km[p] < a.km[p]).length));
const AT = [0, 1, 2].map((p) => Array.from({ length: 8 }, (_, s) => RANK[p].indexOf(s)));
const HEIGHT = [0, 1, 2].map((p) => {
  const k = people.map((q) => q.km[p]), lo = Math.min(...k), hi = Math.max(...k);
  return people.map((q, i) => ((q.km[p] - lo) / (hi - lo)) * 211 + 26 * RANK[p][i]);
});

export type Badge = { id: string; title: string; sub: string; date?: string; p: number; note: string };
export const badges: Badge[] = [
  { id: 'snail', title: 'No rush', sub: 'A whole hour, nice and slow.', date: 'Wed 16 Dec', p: 1, note: '' },
  { id: 'frog', title: 'Wet socks', sub: 'It rained. You went anyway.', date: 'Tue 15 Dec with Joan', p: 1, note: '' },
  { id: 'robin', title: 'Early bird', sub: 'Out of the door before eight.', date: 'Mon 14 Dec', p: 1, note: '' },
  { id: 'cater', title: 'First steps', sub: 'Your very first walk with somebody.', date: 'Sat 12 Dec with Callum', p: 1, note: '' },
  { id: 'dog', title: 'Good company', sub: 'Walk with three different people in a week.', p: 0.67, note: '2 of 3 people' },
  { id: 'rabbit', title: 'One hundred', sub: 'Walk a hundred kilometres.', p: 0.42, note: '42 of 100 km' },
  { id: 'swans', title: 'Same again', sub: 'Walk with the same person twice.', p: 0.5, note: '1 of 2 walks' },
  { id: 'goose', title: 'Long way round', sub: 'Go all the way round the lake in one walk.', p: 0.2, note: '1.1 of 5.4 km' },
  { id: 'fox', title: 'After dark', sub: 'Set off after the streetlights come on.', p: 0.03, note: 'Not yet' },
];

export type Msg = { key: number; kind: 'note' | 'text' | 'badge' | 'head' | 'typing' | 'photos'; text: string; me: boolean; badge?: string; y: N; pop: N };
const TALL = { note: 40, text: 41, typing: 41, badge: 158, head: 130, photos: 214 };
export type Item = { id: string; home: [number, number]; homeSize: number; at: [number, number]; wear: number; tagX: number; x: N; y: N; sz: N; show: N; shake: N };
const item = (id: string, home: [number, number], homeSize: number, at: [number, number], wear: number, tagX: number): Item => ({ id, home, homeSize, at, wear, tagX, x: sv(home[0]), y: sv(home[1]), sz: sv(homeSize), show: sv(0), shake: sv(0) });
export const items = [
  item('bow', [60, 372], 82, [236, 440], 190, 60), item('shades', [131, 370], 86, [236, 306], 268, 131), item('phones', [199, 306], 126, [238, 210], 420, 199),
  item('hearts', [268, 366], 86, [236, 306], 276, 268), item('stars', [342, 380], 82, [236, 306], 276, 338),
];

// ───────── store
const init = {
  tab: 0, period: 0, mode: 0, badge: 2, unread: 1, free: true, sheet: false, chat: false, picking: false,
  worn: null as string | null, flying: -1, burst: 0, who: CALLUM, mood: 'n', draft: '', caps: true, photoTop: 0,
  threads: {} as Record<number, Msg[]>, on: {} as Record<string, 0 | 1 | 2>,
};
export type State = typeof init;
let st: State = init;
const subs = new Set<() => void>();
export const get = () => st;
const put = (p: Partial<State>) => { st = { ...st, ...p }; subs.forEach((f) => f()); };
export const useStore = <T,>(pick: (s: State) => T): T => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => pick(st), () => pick(st));

// ───────── motion values, grouped by who reads them
const s = sv(0), Hh = sv(874), w = [sv(1), sv(0), sv(0), sv(0)];
export const g = {
  w, hp: many(8, () => 1), slot: many(8, (i) => i), rise: many(8, () => 0), born: many(8, () => 0), f: sv(2), panX: sv(0), panY: sv(0), kmMix: sv(1), kmPrev: sv(0), period: sv(0), tab: sv(0),
  from: makeMutable<Pose[] | null>(null), s, H: Hh,
};
export const b = {
  s, H: Hh, wb: w[1], bf: sv(2), strip: sv(0), spin: sv(0), mode: sv(0), mp: many(9, () => 1), touch: sv(0), tx: sv(201), ty: sv(400), back: sv(1), backI: sv(-1), flying: sv(-1), badge: sv(2),
  from: makeMutable<Pose[] | null>(null), vel: sv(0), det: sv(1),
};
/** Screen points per design point. */
export const zoom = sv(1);
export const pick = sv(0), squash = sv(1), pinS = sv(1), flight = sv(0), burst = sv(1);
export const flightFrom = makeMutable<Pose>(pose(201, 325, 205));
export const c = { cs: sv(0), kb: sv(0), headIn: sv(1), badgeIn: sv(1), H: Hh, headFrom: makeMutable<Pose>(pose(201, 800, 40)), badgeFrom: makeMutable<Pose>(pose(201, 325, 205)), swap: sv(0) };
export const stall = many(7, () => 0);
type G = typeof g; type B = typeof b; type C = typeof c;

// ───────── poses (worklets)
const height = (g: G, i: number) => { 'worklet'; return lerp(HEIGHT[g.kmPrev.value][i], HEIGHT[g.period.value][i], g.kmMix.value); };
export const camH = (g: G) => {
  'worklet';
  const a = Math.min(7, Math.max(0, g.f.value)), lo = Math.floor(a), hi = Math.min(7, lo + 1), at = AT[g.period.value];
  return lerp(height(g, at[lo]), height(g, at[hi]), a - lo);
};
export const focusOf = (g: G, i: number) => { 'worklet'; return Math.max(0, 1 - Math.abs(g.slot[i].value - g.f.value)); };
export const colX = (g: G, i: number) => {
  'worklet';
  const d = g.slot[i].value - g.f.value, a = Math.abs(d);
  return 201 + Math.sign(d) * (a <= 1 ? 120 * a : 120 + 107.5 * (a - 1));
};
export const colTop = (g: G, i: number) => { 'worklet'; return 455 + 0.45 * camH(g) - height(g, i) + (1 - g.rise[i].value) * 330; };
const tabPose = (g: G, t: number, i: number): Pose => {
  'worklet';
  if (t === 0) return pose(MAP[i][0] + g.panX.value, MAP[i][1] + g.panY.value, 78 * g.born[i].value, { op: c01(g.born[i].value * 3) });
  if (t === 1) { const z = lerp(88, 118, focusOf(g, i)); return pose(colX(g, i), colTop(g, i) - z * 0.44 - 2, z); }
  if (t === 2) return i === YOU ? pose(50, 160, 52) : pose(52, ROW[i], 62);
  return i === YOU ? pose(201, 588 + (g.H.value - 874) * 0.5, 306) : pose(MAP[i][0], MAP[i][1] + 60, 0, { op: 0 });
};
export const headPose = (g: G, i: number): Pose => {
  'worklet';
  const to = tabPose(g, g.tab.value, i), from = g.from.value;
  return from ? mix(from[i], to, g.hp[i].value) : to;
};
export const sheetTop = (s: number, H: number) => { 'worklet'; return lerp(637 + H - 874, 108, s); };
export const youPose = (g: G): Pose => {
  'worklet';
  const t = g.s.value;
  return mix(headPose(g, YOU), pose(62, sheetTop(t, g.H.value) + 35, 97), ease(c01(t * 1.15 - 0.1)));
};
export const onYou = (g: G, x: number, y: number) => {
  'worklet';
  const p = headPose(g, YOU);
  return { x: p.x + ((x - 240) / 537.6) * p.size, y: p.y + ((y - 240) / 537.6) * p.size };
};
export const wrap = (d: number) => { 'worklet'; return d - 9 * Math.round(d / 9); };
const GRID = [[201, 378], [78, 281], [323, 283], [201, 570], [78, 477], [325, 477], [201, 770], [78, 672], [323, 672]];
const sheetPose = (b: B, i: number): Pose => {
  'worklet';
  const m = b.mode.value, d = wrap(i - b.bf.value), a = Math.abs(d), base = sheetTop(b.s.value, b.H.value) - 108;
  if (m === 0) {
    const th = (d * 40 * Math.PI) / 180, z = (Math.cos(th) + 1) / 2;
    return pose(201 + 190 * Math.sin(th), base + 336 - (1 - z) * 46, 214 * (0.4 + 0.6 * Math.pow(z, 2.8)), { ry: th * 0.92, op: z > 0.5 ? 1 : lerp(0.16, 1, c01((z / 0.5) * 1.4 - 0.4)), z });
  }
  if (m === 1) {
    const [px, py] = GRID[i], qx = px - b.tx.value, qy = py - b.ty.value, r2 = qx * qx + qy * qy, t = b.touch.value;
    const bump = t * (0.42 * Math.exp(-r2 / 15000) - 0.3 * (1 - Math.exp(-r2 / 50000)));
    return pose(px + qx * t * 0.05, base + lerp(108, py, b.H.value / 874) + qy * t * 0.05, 142 * (1 + bump), { z: 1 + bump });
  }
  const x = Math.sign(d) * (a <= 1 ? 139 * a : a <= 2 ? 139 + 57 * (a - 1) : 196 + 60 * (a - 2));
  const y = a <= 1 ? 326 + 98 * a * a : a <= 2 ? 424 + 118 * (a - 1) : 542 + 60 * (a - 2);
  const z = a <= 1 ? lerp(214, 118, a) : a <= 2 ? lerp(118, 90, a - 1) : 90 - 30 * Math.min(1, a - 2);
  return pose(201 + x, base + y, z, { rz: d * 0.05, op: a <= 1 ? 1 : a <= 2 ? lerp(1, 0.32, a - 1) : lerp(0.32, 0, Math.min(1, a - 2)), z: 5 - a });
};
export const sheetNow = (b: B, i: number): Pose => {
  'worklet';
  const to = sheetPose(b, i), from = b.from.value;
  return from ? mix(from[i], to, b.mp[i].value) : to;
};
export const badgePose = (b: B, i: number): Pose => {
  'worklet';
  const away = i === b.flying.value, k = away || i === b.backI.value ? b.back.value : 1;
  const x = 49 + 75.6 * i - b.strip.value, st = pose(x, lerp(724 + b.H.value - 874, 330, b.s.value), 66 * Math.max(0, k));
  let t = b.s.value;
  // badges peel off the strip slightly out of step
  if (t > 0 && t < 1) t = c01(t * 1.25 - 0.06 * Math.min(4, Math.abs(wrap(i - b.bf.value))));
  const p = mix(st, sheetNow(b, i), t), edge = lerp(c01((x - 12) / 34) * c01((390 - x) / 34), 1, c01(t * 3));
  return { ...p, ry: p.ry + (i === b.badge.value ? b.spin.value : 0), op: p.op * edge * (away ? 0 : 1) };
};
const bez = (a: number, q: number, r: number, d: number, u: number) => { 'worklet'; const v = 1 - u; return v * v * v * a + 3 * v * v * u * q + 3 * v * u * u * r + u * u * u * d; };
export const flightPose = (g: G, u: number, a: Pose): Pose => {
  'worklet';
  const t = onYou(g, 306, 146), e = ease(u) * 0.5 + u * 0.5;
  return pose(bez(a.x, 225, 455, t.x, e), bez(a.y, 130, 110, t.y, e), lerp(a.size, 33, c01((u - 0.3) / 0.55)), { ry: 4 * Math.PI * Math.pow(u, 0.92), rz: Math.sin(u * 9) * 0.22 });
};
export const chatTop = (c: C) => { 'worklet'; const bot = c.H.value - 874; return lerp(c.H.value + 60, lerp(380 + bot, 108, c.kb.value), c.cs.value); };
export const inputY = (c: C) => { 'worklet'; return lerp(808, 514, c.kb.value) + c.H.value - 874 + (1 - c.cs.value) * 460; };

// ───────── actions
const later = (ms: number, f: () => void) => setTimeout(f, ms);
export const enterMap = () => {
  g.born.forEach((v, i) => (v.value = i === YOU ? 1 : 0));
  [3, 0, 7, 5, 4, 1, 6].forEach((i, n) => go(g.born[i], 1, 210, 15, 0.5 + n * 0.085));
};
export const goTab = (t: number) => {
  if (t === st.tab) { if (t === 1) go(g.f, RANK[st.period][YOU], 120, 20); return; }
  g.from.value = people.map((_, i) => headPose(g, i));
  g.tab.value = t;
  w.forEach((v, i) => go(v, i === t ? 1 : 0, 150, 24));
  g.hp.forEach((v, i) => {
    const far = Math.abs(g.slot[i].value - g.f.value);
    v.value = 0; go(v, 1, i === YOU ? 150 : 125, 17, i === YOU ? 0 : t === 1 ? far * 0.035 : i * 0.02);
    g.born[i].value = 1;
    if (t === 1) { g.rise[i].value = 0; go(g.rise[i], 1, 130, 17, 0.05 + far * 0.05); }
  });
  if (t === 3) {
    [0, 0, 0, 0.16, 0.2, 0.3, 0.52].forEach((at, i) => { stall[i].value = 0; go(stall[i], 1, 190, i === 2 ? 20 : 17, at); });
    [2, 1, 3, 0, 4].forEach((k, n) => { items[k].show.value = 0; go(items[k].show, 1, 240, 14, 0.5 + n * 0.09); });
  }
  put({ tab: t });
};
export const setPeriod = (p: number) => {
  if (p === st.period) return;
  g.kmPrev.value = st.period; g.period.value = p; g.kmMix.value = 0; go(g.kmMix, 1, 110, 17);
  g.slot.forEach((v, i) => go(v, RANK[p][i], 110, 16, RANK[p][i] * 0.02));
  go(g.f, RANK[p][YOU], 100, 18);
  put({ period: p });
};
export const standing = (p: number) => {
  const r = 8 - RANK[p][YOU];
  if (r === 1) return 'You’re 1st · nobody left to catch';
  const next = people[AT[p][8 - r + 1]];
  return `You’re ${['', '1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][r]} · ${(next.km[p] - people[YOU].km[p]).toFixed(1)} km behind ${next.name}`;
};
const setBadge = (i: number) => { b.badge.value = i; put({ badge: i }); };
export const openSheet = (i?: number, vel?: number) => {
  if (i !== undefined) { setBadge(i); b.bf.value = i; } else if (!st.sheet) b.bf.value = st.badge;
  go(s, 1, 150, 19, 0, vel); b.det.value = st.mode === 1 ? 0 : 1;
  put({ sheet: true });
};
export const closeSheet = (vel?: number) => {
  go(pick, 0); go(s, 0, 150, 20, 0, vel);
  go(b.strip, Math.min(303, Math.max(0, 49 + 75.6 * st.badge - 201)), 150, 24);
  put({ sheet: false, picking: false });
};
export const cycleMode = () => {
  b.from.value = badges.map((_, i) => sheetNow(b, i));
  const mode = (st.mode + 1) % 3; b.mode.value = mode;
  b.mp.forEach((v, i) => { v.value = 0; go(v, 1, 170, 17, Math.abs(wrap(i - b.bf.value)) * 0.035); });
  go(b.det, mode === 1 ? 0 : 1, 170, 24, mode === 1 ? 0 : 0.12);
  put({ mode });
};
export const tapBadge = (i: number) => {
  if (!st.sheet) return openSheet(i);
  if (st.mode === 1) { setBadge(i); b.bf.value += wrap(i - b.bf.value); return cycleMode(); }
  if (i === st.badge) return twirl();
  const to = b.bf.value + wrap(i - b.bf.value); setBadge(i); go(b.bf, to, 130, 18);
};
export const snapBadge = (vel: number) => { const t = Math.round(b.bf.value + vel * 0.22); setBadge(((t % 9) + 9) % 9); go(b.bf, t, 130, 18, 0, vel); };
export const twirl = () => { b.spin.value = -2 * Math.PI; go(b.spin, 0, 60, 12); };
export const wear = () => {
  const id = badges[st.badge].id, n = st.badge;
  if (st.worn === id) {
    go(pinS, 0, 260, 22);
    later(260, () => { put({ worn: null }); pinS.value = 0; go(pinS, 1, 260, 14); });
    return;
  }
  flightFrom.value = sheetNow(b, n);
  go(g.f, RANK[st.period][YOU]);
  b.flying.value = n; b.back.value = 0; flight.value = 0;
  flight.value = withTiming(1, { duration: 1000, easing: Easing.linear });
  closeSheet(); put({ flying: n });
  later(500, () => go(squash, 0.74, 260, 20));
  later(1000, () => {
    b.backI.value = n; b.flying.value = -1; pinS.value = 1;
    burst.value = 0; burst.value = withTiming(1, { duration: 800, easing: Easing.linear });
    go(squash, 1, 330, 11, 0, 9); go(b.back, 1, 260, 14, 0.12);
    put({ worn: id, flying: -1, burst: st.burst + 1 });
  });
};
export const primary = () => { if (badges[st.badge].date) return wear(); closeSheet(); later(180, () => goTab(0)); };
export const secondary = () => { if (!badges[st.badge].date) return twirl(); go(pick, st.picking ? 0 : 1, 190, 18); put({ picking: !st.picking }); };

// ── chat
let key = 0, script = 0;
const msg = (kind: Msg['kind'], text = '', me = false, badge?: string): Msg => ({ key: ++key, kind, text, me, badge, y: sv(-10), pop: sv(0) });
export const NONE: Msg[] = [];
const list = () => st.threads[st.who] ?? NONE;
const save = (l: Msg[]) => put({ threads: { ...st.threads, [st.who]: l } });
/** Stack messages up from the composer, each on its own slightly later spring. */
const flow = (now = false) => {
  let y = 0, below: Msg | undefined, n = 0;
  for (const m of [...list()].reverse()) {
    if (below) y += below.me === m.me ? 6 : 14;
    if (now) m.y.value = y; else go(m.y, y, 230 - Math.min(6, n) * 18, 21, n * 0.012);
    y += TALL[m.kind]; below = m; n++;
  }
};
const add = (m: Msg, now = false) => { save([...list(), m]); if (now) m.pop.value = 1; else go(m.pop, 1, 260, 17); flow(now); };
const run = (tk: number, who: number, todo: Msg[]) => {
  if (!todo.length || tk !== script || who !== st.who) return;
  const dots = msg('typing'); add(dots);
  later(1150, () => {
    if (who !== st.who || !list().includes(dots)) return;
    save(list().filter((m) => m !== dots));
    if (tk !== script) return flow();
    const m = todo[0];
    if (m.kind === 'head') put({ mood: 'happy' });
    if (m.kind === 'photos') later(900, () => put({ mood: 'n' }));
    add(m); later(650, () => run(tk, who, todo.slice(1)));
  });
};
export const openChat = (i: number, from?: Pose, sendBadge = false) => {
  if (i === YOU) return;
  const was = st.sheet;
  c.headFrom.value = from ?? headPose(g, i); c.headIn.value = 0; go(c.headIn, 1, 140, 18);
  c.kb.value = 0; go(c.cs, 1, 150, 20);
  put({ who: i, chat: true, mood: sendBadge ? 'oh' : 'n', draft: '', caps: true, unread: i === 7 ? 0 : st.unread });
  if (!list().length) {
    if (i === CALLUM) { add(msg('note', 'You walked together on Saturday'), true); add(msg('text', 'Morning! I’m out already.'), true); add(msg('text', 'Come and find me.'), true); }
    else { add(msg('note', 'Free near you'), true); add(msg('text', people[i].last.replace('You: ', '').replace(' I said …', ' I said so.')), true); }
  }
  if (sendBadge) {
    const bd = badges[st.badge], tk = ++script;
    c.badgeFrom.value = sheetNow(b, st.badge); c.badgeIn.value = 0; go(c.badgeIn, 1, 95, 14);
    add(msg('badge', bd.title, true, bd.id), true);
    later(700, () => tk === script && put({ mood: 'happy' }));
    later(1700, () => run(tk, i, i === CALLUM ? [msg('head'), msg('text', 'Get in! That deserves a snack.')] : [msg('text', 'Look at that. Very smart.')]));
  }
  if (was) { go(pick, 0); go(s, 0, 120, 20); put({ sheet: false, picking: false }); }
};
export const closeChat = (vel?: number) => { go(c.cs, 0, 150, 22, 0, vel); go(c.kb, 0, 170, 24); put({ chat: false, mood: 'n' }); };
export const openKeys = () => go(c.kb, 1, 170, 22);
export const send = () => {
  const t = st.draft.trim(), l = t.toLowerCase(), who = st.who; if (!t) return;
  save(list().filter((m) => m.kind !== 'typing')); add(msg('text', t, true)); put({ draft: '', caps: true });
  const tk = ++script, food = /food|snack|bring/.test(l);
  later(800, () => run(tk, who, food && who === CALLUM ? [msg('text', 'Of course I did.'), msg('photos'), msg('text', 'Still warm. Better be quick.')]
    : [msg('text', l.includes('where') ? 'By the bandstand. Look for the hat.' : l.includes('?') ? 'Always. Usual spot?' : ['Ha! See you out there.', 'On my way round.', 'Go on then.'][tk % 3])]));
};
export const press = (k: string) => {
  if (c.kb.value < 0.5) openKeys();
  if (k === '⌫') { const d = st.draft.slice(0, -1); return put({ draft: d, caps: !d }); }
  if (k === '⇧') return put({ caps: !st.caps });
  if (k === '⏎') return send();
  if (st.draft.length < 34) put({ draft: st.draft + (st.caps ? k.toUpperCase() : k), caps: false });
};
const DICT = ['Bring', 'the', 'food?', 'for', 'you', 'where', 'morning', 'walk', 'lake', 'coming', 'snack', 'there', 'now', 'fancy', 'quick', 'warm'];
export const suggestions = (draft: string, l: Msg[]) => {
  if (!draft) return l.some((m) => m.me && m.kind === 'text') ? ['Fancy', 'Morning', 'I’m'] : ['Morning', 'Where', 'I’m'];
  const word = draft.split(' ').pop()!; if (!word) return ['the', 'food?', 'you'];
  const q = word.toLowerCase();
  return [word, ...DICT.filter((d) => d.toLowerCase().startsWith(q) && d.toLowerCase() !== q), 'you', 'there'].slice(0, 3);
};
export const suggest = (x: string) => put({ draft: [...st.draft.split(' ').slice(0, -1), x].join(' ') + (x.endsWith('?') ? '' : ' '), caps: false });
export const lastLine = (i: number, th: State['threads']) => { const t = th[i]?.filter((m) => m.kind === 'text').pop(); return t ? (t.me ? 'You: ' : '') + t.text : people[i].last; };
export const shuffle = () => { c.swap.value = 0; go(c.swap, 1, 130, 15); later(170, () => put({ photoTop: 1 - st.photoTop })); };

// ── map & shop
export const toggleFree = () => { go(squash, 1, 330, 10, 0, -4); put({ free: !st.free }); };
export const recentre = () => { go(g.panX, 0, 110, 17); go(g.panY, 0, 110, 17); };
const BIG = 306 / 537.6, price = (i: Item) => book.items[i.id].price!;
export const budget = (on: State['on']) => 11.6 - items.reduce((a, i) => a + (on[i.id] === 2 ? price(i) : 0), 0);
const setOn = (i: Item, v: 0 | 1 | 2) => put({ on: { ...st.on, [i.id]: v } });
const home = (i: Item) => { setOn(i, 0); go(i.x, i.home[0], 150, 17); go(i.y, i.home[1], 170, 17); go(i.sz, i.homeSize, 170, 20); };
export const tapItem = (i: Item) => {
  if (st.on[i.id] !== 2) return tryWear(i);
  const p = onYou(g, i.at[0], i.at[1]); i.x.value = p.x; i.y.value = p.y; i.sz.value = i.wear * BIG; home(i);
};
const EYES = ['shades', 'hearts', 'stars'];
const tryWear = (i: Item) => {
  const swaps = items.filter((o) => o !== i && st.on[o.id] === 2 && EYES.includes(o.id) && EYES.includes(i.id));
  if (price(i) > budget(st.on) + swaps.reduce((a, o) => a + price(o), 0) + 0.001) {
    home(i); i.shake.value = withSequence(...[0.6, -0.5, 0.35, -0.2, 0].map((v) => withTiming(v, { duration: 70 }))); return;
  }
  swaps.forEach(tapItem); setOn(i, 1);
  const p = onYou(g, i.at[0], i.at[1]);
  go(i.x, p.x, 130, 16); go(i.y, p.y, 130, 16); go(i.sz, i.wear * BIG, 150, 16);
  later(520, () => { if (st.on[i.id] === 1) { setOn(i, 2); go(squash, 1, 330, 13, 0, -4.5); } });
};
export const holdItem = (id: string) => { const i = items.find((x) => x.id === id)!; setOn(i, 1); go(i.sz, i.homeSize * 1.25); };
export const dropItem = (id: string) => { const i = items.find((x) => x.id === id)!; if (i.y.value > 440) tryWear(i); else home(i); };
export const undress = () => items.filter((i) => st.on[i.id] === 2).forEach(tapItem);
export const pinsFor = (worn: string | null, on: State['on']): Pin[] => [
  worn ? { key: worn, art: book.badges[worn], at: [306, 146], size: 150, scale: pinS } : { key: 'daisy', art: book.daisy, at: [308, 146], size: 62, scale: pinS },
  ...items.filter((i) => on[i.id] === 2).map((i): Pin => ({ key: i.id, art: book.items[i.id], at: i.at, size: i.wear })),
];
