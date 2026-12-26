// Writes the shared drawings as Blood constants: stroll-blood/src/art_data.blood.
// Blood's SVG has no dashes and no clip paths, so dashed lines are cut into
// pieces here, and badge outlines are also written as plain points to clip against.
import fs from 'node:fs';
const HALF = Math.PI / 180;

/** Any path → polylines. Handles the commands the art uses. */
export function flatten(d, steps = 10) {
  const t = d.match(/[a-zA-Z]|-?\d*\.?\d+/g); let i = 0, x = 0, y = 0, sx = 0, sy = 0, cmd = '', cur = null; const out = [];
  const n = () => +t[i++], to = (a, b) => { cur.push([a, b]); x = a; y = b; };
  while (i < t.length) {
    if (/[a-zA-Z]/.test(t[i])) cmd = t[i++];
    if (cmd === 'M') { x = sx = n(); y = sy = n(); cur = [[x, y]]; out.push(cur); cmd = 'L'; }
    else if (cmd === 'L') to(n(), n());
    else if (cmd === 'h') to(x + n(), y); else if (cmd === 'v') to(x, y + n());
    else if (cmd === 'Z' || cmd === 'z') { cur.closed = true; if (x !== sx || y !== sy) to(sx, sy); }
    else if (cmd === 'Q') { const [a, b, c, e] = [n(), n(), n(), n()], X = x, Y = y; for (let k = 1; k <= steps; k++) { const u = k / steps, v = 1 - u; to(v * v * X + 2 * v * u * a + u * u * c, v * v * Y + 2 * v * u * b + u * u * e); } }
    else if (cmd === 'C') { const [a, b, c, e, f, g] = [n(), n(), n(), n(), n(), n()], X = x, Y = y; for (let k = 1; k <= steps; k++) { const u = k / steps, v = 1 - u; to(v ** 3 * X + 3 * v * v * u * a + 3 * v * u * u * c + u ** 3 * f, v ** 3 * Y + 3 * v * v * u * b + 3 * v * u * u * e + u ** 3 * g); } }
    else if (cmd === 'A') {
      let [rx, ry, rot, big, sweep, X, Y] = [n(), n(), n(), n(), n(), n(), n()];
      const p = rot * HALF, c = Math.cos(p), s = Math.sin(p), dx = (x - X) / 2, dy = (y - Y) / 2, a = c * dx + s * dy, b = -s * dx + c * dy;
      const l = (a / rx) ** 2 + (b / ry) ** 2; if (l > 1) { rx *= Math.sqrt(l); ry *= Math.sqrt(l); }
      const q = (big === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - rx * rx * b * b - ry * ry * a * a) / (rx * rx * b * b + ry * ry * a * a)));
      const cx = (q * rx * b) / ry, cy = (-q * ry * a) / rx, ox = c * cx - s * cy + (x + X) / 2, oy = s * cx + c * cy + (y + Y) / 2;
      const a0 = Math.atan2((b - cy) / ry, (a - cx) / rx); let da = Math.atan2((-b - cy) / ry, (-a - cx) / rx) - a0;
      if (sweep && da < 0) da += 2 * Math.PI; if (!sweep && da > 0) da -= 2 * Math.PI;
      const m = Math.max(4, Math.ceil(Math.abs(da) / (Math.PI / 12)));
      for (let k = 1; k <= m; k++) { const u = a0 + (da * k) / m; to(ox + rx * Math.cos(u) * c - ry * Math.sin(u) * s, oy + rx * Math.cos(u) * s + ry * Math.sin(u) * c); }
    } else throw new Error(`path command ${cmd}`);
  }
  return out;
}
const f1 = (v) => String(Math.round(v * 10) / 10);
/** Cuts a path into dashes, the way stroke-dasharray would. */
export function dashes(d, [on, off]) {
  let out = '';
  for (const line of flatten(d)) {
    let left = on, pen = true, seg = `M${f1(line[0][0])} ${f1(line[0][1])}`;
    for (let i = 1; i < line.length; i++) {
      let [ax, ay] = line[i - 1]; const [bx, by] = line[i];
      for (;;) {
        const len = Math.hypot(bx - ax, by - ay);
        if (len < left) { left -= len; if (pen) seg += `L${f1(bx)} ${f1(by)}`; break; }
        ax += ((bx - ax) * left) / len; ay += ((by - ay) * left) / len;
        if (pen) out += `${seg}L${f1(ax)} ${f1(ay)}`; else seg = `M${f1(ax)} ${f1(ay)}`;
        pen = !pen; left = pen ? on : off;
      }
    }
    if (pen && seg.includes('L')) out += seg;
  }
  return out;
}

export function blood(art, file) {
  const inks = [], sils = [], eyes = [], smiles = [], pts = [], arts = [], seen = {};
  const hex = (c) => { if (!c || c === 'none') return '0'; if (c === 'c') return '1'; let h = c.slice(1); if (h.length === 3) h = [...h].map((q) => q + q).join(''); return `0xFF${h.toUpperCase()}`; };
  const num = (v) => { const s = String(Math.round(v * 100) / 100); return s.includes('.') ? s : s + '.0'; };
  const add = (list, make, rows = []) => { const from = list.length; rows.forEach((r) => list.push(make(r))); return `Span { from: ${from}, to: ${list.length} }`; };
  const ink = (s) => {
    const f = [`d: "${s.dash ? dashes(s.d, s.dash) : s.d}"`];
    if (hex(s.f) !== '0') f.push(`fill: ${hex(s.f)}`); if (hex(s.s) !== '0') f.push(`stroke: ${hex(s.s)}`, `width: ${num(s.w)}`);
    if (s.o !== undefined && s.o !== 1) f.push(`opacity: ${num(s.o)}`); if (s.m) f.push(`mood: ${s.m === 'oh' ? 2 : 1}`); if (s.eo) f.push('even: true');
    return `Ink { ${f.join(', ')} }`;
  };
  const one = (name, a, outline) => {
    const b = a.box ?? [-a.vb * 0.06, -a.vb * 0.06, a.vb * 1.12, a.vb * 1.12], f = [`x: ${num(b[0])}, y: ${num(b[1])}, w: ${num(b[2])}, h: ${num(b[3])}`, `inks: ${add(inks, ink, a.shapes)}`];
    if (a.vb) f.push(`vb: ${num(a.vb)}`);
    if (a.sil?.length) f.push(`sil: ${add(sils, (d) => `"${d}"`, a.sil)}`);
    if (a.after?.length) f.push(`after: ${add(inks, ink, a.after)}`);
    if (a.eyes?.length) f.push(`eyes: ${add(eyes, (e) => `Eye { x: ${num(e.x)}, y: ${num(e.y)}, rx: ${num(e.rx)}, ry: ${num(e.ry)}, r: ${num(e.r)} }`, a.eyes)}`);
    if (a.happy?.length) f.push(`happy: ${add(smiles, (d) => `"${d}"`, a.happy)}`);
    if (a.accent) f.push(`accent: ${hex(a.accent)}`);
    if (outline) f.push(`rim: ${add(pts, ([x, y]) => `(${num(x)}, ${num(y)})`, flatten(a.sil[0], 5).flat())}`);
    seen[name] = arts.length; arts.push(`pub const ${name}: Art = Art { ${f.join(', ')} }`);
  };
  const up = (s) => s.replace(/([A-Z])/g, '_$1').toUpperCase();
  for (const [k, a] of Object.entries(art.heads)) one('HEAD_' + up(k), a);
  for (const [k, a] of Object.entries(art.badges)) one('BADGE_' + up(k), a, true);
  for (const [k, a] of Object.entries(art.items)) one('ITEM_' + up(k), a);
  for (const [k, a] of Object.entries(art.stall)) one('STALL_' + up(k), a);
  for (const [k, a] of Object.entries(art.photos)) one('PHOTO_' + up(k), a);
  for (const [k, a] of Object.entries(art.icons)) one('ICON_' + up(k), { box: [0, 0, 24, 24], shapes: a });
  for (const k of ['daisy', 'badgeBack', 'map', 'boathouse', 'bandstand', 'cart', 'hillsBack', 'hillsFront']) one(up(k), art[k]);
  const table = (n, t, l) => `pub const ${n}: [${t}; ${l.length}] = [\n    ${l.join(',\n    ')},\n]\n`;
  const labels = art.map.labels.map(([t, x, y, r]) => `Label { text: "${t}", x: ${num(x)}, y: ${num(y)}, turn: ${num(r)} }`);
  fs.writeFileSync(file, `// Written by art/build.mjs. Change the art there.\nnamespace app\n\n${arts.join('\n')}\n\n${table('SILS', 'str', sils)}\n${table('EYES', 'Eye', eyes)}\n${table('SMILES', 'str', smiles)}\n${table('RIMS', '(f32, f32)', pts)}\n${table('LABELS', 'Label', labels)}\n${table('INKS', 'Ink', inks)}`);
  console.log('art_data.blood', inks.length, 'shapes,', pts.length, 'rim points');
}
