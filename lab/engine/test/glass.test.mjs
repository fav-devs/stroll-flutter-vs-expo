import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { deflateSync, crc32 } from 'node:zlib'
import { decodePng, encodePng, crop, resize, judgeGlass } from '../glass.mjs'

// The stage of SPEC.md at 1 or 2 pixels per point
const COLORS = ['FF5A2A', '1B8CF8', 'C2EF45', '111114', 'FFFFFF', 'A3123A'].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)))
function stage(k = 1) {
  const w = 360 * k, h = 420 * k, data = new Uint8Array(w * h * 3)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const py = y / k, line = py >= 30 && (py - 30) % 60 < 3; data.set(line ? [255, 255, 255] : COLORS[Math.floor(x / k / 24) % 6], (y * w + x) * 3) }
  return { width: w, height: h, data }
}
/** Blur and a white tint where the glass is. */
function glass(img, k = 1, { radius = 14, tint = 0.2, shift = 0 } = {}) {
  const out = { ...img, data: Uint8Array.from(img.data) }, r = radius * k, x0 = (60 + shift) * k, x1 = x0 + 240 * k
  for (let y = 150 * k; y < 270 * k; y++) for (let x = x0; x < x1; x++) for (let c = 0; c < 3; c++) {
    let s = 0, n = 0; for (let u = x - r; u <= x + r; u += k) { s += img.data[(y * img.width + Math.min(img.width - 1, Math.max(0, u))) * 3 + c]; n++ }
    out.data[(y * img.width + x) * 3 + c] = (s / n) * (1 - tint) + 255 * tint
  }
  return out
}
const none = stage(), blurred = glass(none)

test('kept: the same glass again, also with a little noise', () => {
  assert.equal(judgeGlass(blurred, blurred, none).verdict, 'kept')
  const noisy = { ...blurred, data: blurred.data.map((v, i) => Math.max(0, Math.min(255, v + ((i * 7919) % 5) - 2))) }
  const j = judgeGlass(blurred, noisy, none); assert.equal(j.verdict, 'kept'); assert.ok(j.strength > 0.1)
})
test('gone: after looks like the bare backdrop', () => { const j = judgeGlass(blurred, none, none); assert.equal(j.verdict, 'gone'); assert.equal(j.left, 0) })
test('gone: only a breath of tint is left', () => assert.equal(judgeGlass(blurred, glass(none, 1, { radius: 0, tint: 0.03 }), none).verdict, 'gone'))
test('changed: weaker glass, and glass in the wrong place, with a number', () => {
  const j = judgeGlass(blurred, glass(none, 1, { radius: 4, tint: 0.1 }), none); assert.equal(j.verdict, 'changed'); assert.ok(j.left > 0.2 && j.left < 1, String(j.left))
  assert.equal(judgeGlass(blurred, glass(none, 1, { shift: 60 }), none).verdict, 'changed')
})
test('unknown: no glass before, other sizes, no reference', () => {
  assert.equal(judgeGlass(none, none, none).verdict, 'unknown'); assert.equal(judgeGlass(blurred, stage(2), none).verdict, 'unknown')
  assert.equal(judgeGlass(blurred, none, null).verdict, 'unknown'); assert.equal(judgeGlass(blurred, blurred, null).verdict, 'kept')
})
test('works at 2 pixels per point', () => { const n = stage(2), b = glass(n, 2); assert.equal(judgeGlass(b, b, n).verdict, 'kept'); assert.equal(judgeGlass(b, n, n).verdict, 'gone') })

test('PNG there and back, crop and resize', () => {
  const back = decodePng(encodePng(blurred)); assert.deepEqual(back, blurred)
  const c = crop(blurred, 24, 40, 24, 10); assert.deepEqual([c.width, c.height, ...c.data.slice(0, 3)], [24, 10, ...COLORS[1]]); assert.throws(() => crop(blurred, 400, 0, 10, 10))
  assert.deepEqual([...resize(stage(2), 360, 420).data.slice(0, 6)], [...none.data.slice(0, 6)])
})
test('PNG filters, 16 bit, palette and alpha', () => {
  const chunk = (type, body) => { const t = Buffer.from(type), b = Buffer.alloc(8); b.writeUInt32BE(body.length); t.copy(b, 4); const e = Buffer.alloc(4); e.writeUInt32BE(crc32(Buffer.concat([t, body]))); return Buffer.concat([b, body, e]) }
  const png = (w, h, depth, color, raw, extra = []) => { const head = Buffer.alloc(13); head.writeUInt32BE(w); head.writeUInt32BE(h, 4); head[8] = depth; head[9] = color; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), ...extra, chunk('IDAT', deflateSync(Buffer.from(raw))), chunk('IEND', Buffer.alloc(0))]) }
  assert.deepEqual([...decodePng(png(2, 1, 8, 6, [0, 200, 100, 50, 255, 200, 100, 50, 0])).data], [200, 100, 50, 0, 0, 0])
  assert.deepEqual([...decodePng(png(1, 1, 16, 2, [0, 10, 99, 20, 99, 30, 99])).data], [10, 20, 30])
  assert.deepEqual([...decodePng(png(4, 1, 1, 3, [0, 0b01010000], [chunk('PLTE', Buffer.from([1, 2, 3, 7, 8, 9]))])).data], [1, 2, 3, 7, 8, 9, 1, 2, 3, 7, 8, 9])
  // up, average, Paeth on gray
  assert.deepEqual([...decodePng(png(2, 4, 8, 0, [0, 10, 20, 2, 1, 1, 3, 5, 5, 4, 1, 1])).data].filter((_, i) => i % 3 === 0), [10, 20, 11, 21, 10, 20, 11, 21])
  assert.throws(() => decodePng(Buffer.from('nope'))); assert.throws(() => decodePng(encodePng(none).subarray(0, 60)))
})
test('reads a PNG another program wrote', () => {
  const p = decodePng(fs.readFileSync(new URL('../../collector/files/p3.png', import.meta.url))); assert.deepEqual([p.width, p.height], [800, 400]); assert.deepEqual([...p.data.slice(0, 3)], [234, 51, 35]); assert.deepEqual([...p.data.slice((200 * 800 + 400) * 3, (200 * 800 + 400) * 3 + 3)], [255, 0, 0])
})
