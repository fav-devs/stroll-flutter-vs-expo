export const r1 = (n) => Math.round(n * 10) / 10;
export const P = (d, f, o = {}) => ({ d: d.replace(/\s+/g, ' ').trim(), f, ...o });
export const S = (d, s, w = 5, o = {}) => ({ d: d.replace(/\s+/g, ' ').trim(), s, w, ...o });
export const ell = (cx, cy, rx, ry = rx, rot = 0) => {
  const a = (rot * Math.PI) / 180, dx = rx * Math.cos(a), dy = rx * Math.sin(a);
  return `M${r1(cx - dx)} ${r1(cy - dy)}A${rx} ${ry} ${rot} 1 0 ${r1(cx + dx)} ${r1(cy + dy)}A${rx} ${ry} ${rot} 1 0 ${r1(cx - dx)} ${r1(cy - dy)}Z`;
};
export const E = (cx, cy, rx, ry, f, rot = 0, o = {}) => P(ell(cx, cy, rx, ry, rot), f, o);
export const rrect = (x, y, w, h, r) =>
  `M${r1(x + r)} ${r1(y)}L${r1(x + w - r)} ${r1(y)}Q${r1(x + w)} ${r1(y)} ${r1(x + w)} ${r1(y + r)}L${r1(x + w)} ${r1(y + h - r)}Q${r1(x + w)} ${r1(y + h)} ${r1(x + w - r)} ${r1(y + h)}L${r1(x + r)} ${r1(y + h)}Q${r1(x)} ${r1(y + h)} ${r1(x)} ${r1(y + h - r)}L${r1(x)} ${r1(y + r)}Q${r1(x)} ${r1(y)} ${r1(x + r)} ${r1(y)}Z`;
// closed / open Catmull-Rom through points
export const smooth = (pts, closed = true, k = 6) => {
  const n = pts.length, at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += `C${r1(b[0] + (c[0] - a[0]) / k)} ${r1(b[1] + (c[1] - a[1]) / k)} ${r1(c[0] - (e[0] - b[0]) / k)} ${r1(c[1] - (e[1] - b[1]) / k)} ${r1(c[0])} ${r1(c[1])}`;
  }
  return d + (closed ? 'Z' : '');
};
export const poly = (pts) => 'M' + pts.map((p) => p.map(r1).join(' ')).join('L') + 'Z';
// polygon with rounded corners
export const rpoly = (pts, rad) => {
  const n = pts.length; let d = '';
  pts.forEach((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const t = (q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.min(rad, l / 2.1); return [p[0] + ((q[0] - p[0]) * m) / l, p[1] + ((q[1] - p[1]) * m) / l]; };
    const s = t(a), e = t(b);
    d += `${i ? 'L' : 'M'}${r1(s[0])} ${r1(s[1])}Q${r1(p[0])} ${r1(p[1])} ${r1(e[0])} ${r1(e[1])}`;
  });
  return d + 'Z';
};
// bumpy cloud/curls: n arcs round an ellipse
export const curls = (cx, cy, rx, ry, n, from = 0, to = 360, bump = 1.12) => {
  const pts = []; for (let i = 0; i <= n; i++) { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; pts.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]); }
  let d = `M${r1(pts[0][0])} ${r1(pts[0][1])}`;
  for (let i = 1; i <= n; i++) { const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); d += `A${r1((l / 2) * bump)} ${r1((l / 2) * bump)} 0 0 1 ${r1(pts[i][0])} ${r1(pts[i][1])}`; }
  return d + 'Z';
};
export const scalePts = (pts, k, cx = 120, cy = 120) => pts.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
export const radial = (n, fn, cx = 120, cy = 120) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2 - Math.PI / 2, r = fn(a, i); return [cx + r * Math.cos(a), cy + r * Math.sin(a)]; });
export const rng = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
