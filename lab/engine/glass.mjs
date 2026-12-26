// Reads PNG pictures without any package and decides whether the glass is still there.
import { inflateSync, deflateSync, crc32 } from 'node:zlib'

/** → {width, height, data: RGB bytes}. Takes 8 and 16 bit, gray, color, palette and alpha (laid on black). */
export function decodePng(buf) {
  if (buf.length < 33 || buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG')
  let at = 8, head = null, palette = null; const parts = []
  while (at + 8 <= buf.length) {
    const n = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + n); at += 12 + n
    if (type === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], color: body[9], lace: body[12] }
    else if (type === 'PLTE') palette = body; else if (type === 'IDAT') parts.push(body); else if (type === 'IEND') break
  }
  if (!head || !parts.length) throw new Error('the PNG is cut off')
  const { width, height, depth, color } = head, channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[color]
  if (head.lace) throw new Error('interlaced PNG'); if (!channels || !(depth === 8 || depth === 16 || color === 3)) throw new Error(`PNG with ${depth} bits, type ${color}`)
  if (width * height > 60e6) throw new Error('the PNG is too big')
  const step = Math.max(1, (channels * depth) >> 3), line = Math.ceil((width * channels * depth) / 8), raw = inflateSync(Buffer.concat(parts), { maxOutputLength: (line + 1) * height + 1024 })
  if (raw.length < (line + 1) * height) throw new Error('the PNG is cut off')
  const px = new Uint8Array(line * height)
  for (let y = 0; y < height; y++) {
    const f = raw[y * (line + 1)], from = y * (line + 1) + 1, to = y * line
    for (let x = 0; x < line; x++) {
      const a = x >= step ? px[to + x - step] : 0, b = y ? px[to + x - line] : 0, c = x >= step && y ? px[to + x - line - step] : 0; let p = 0
      if (f === 1) p = a; else if (f === 2) p = b; else if (f === 3) p = (a + b) >> 1
      else if (f === 4) { const q = a + b - c, da = Math.abs(q - a), db = Math.abs(q - b), dc = Math.abs(q - c); p = da <= db && da <= dc ? a : db <= dc ? b : c }
      px[to + x] = raw[from + x] + p
    }
  }
  const data = new Uint8Array(width * height * 3), wide = depth === 16 ? 2 : 1
  for (let y = 0, o = 0; y < height; y++) for (let x = 0; x < width; x++, o += 3) {
    const i = y * line + x * channels * wide
    if (color === 3) { const bit = x * depth, v = (px[y * line + (bit >> 3)] >> (8 - depth - (bit & 7))) & ((1 << depth) - 1); data[o] = palette[v * 3]; data[o + 1] = palette[v * 3 + 1]; data[o + 2] = palette[v * 3 + 2] }
    else { const k = channels < 3 ? 0 : wide, alpha = channels === 4 || channels === 2 ? px[i + (channels - 1) * wide] / 255 : 1; data[o] = px[i] * alpha; data[o + 1] = px[i + k] * alpha; data[o + 2] = px[i + 2 * k] * alpha }
  }
  return { width, height, data }
}

export function encodePng({ width, height, data }) {
  const raw = Buffer.alloc((width * 3 + 1) * height)
  for (let y = 0; y < height; y++) { // the "sub" filter: small enough, and quick
    const o = y * (width * 3 + 1); raw[o] = 1
    for (let x = 0; x < width * 3; x++) raw[o + 1 + x] = data[y * width * 3 + x] - (x > 2 ? data[y * width * 3 + x - 3] : 0)
  }
  const chunk = (type, body) => { const b = Buffer.alloc(body.length + 12); b.writeUInt32BE(body.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); b.writeUInt32BE(crc32(b.subarray(4, body.length + 8)), body.length + 8); return b }
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = 2
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))])
}

export function crop(img, x, y, w, h) {
  x = Math.max(0, Math.round(x)); y = Math.max(0, Math.round(y)); w = Math.min(img.width - x, Math.round(w)); h = Math.min(img.height - y, Math.round(h))
  if (w < 1 || h < 1) throw new Error('the area lies outside the picture')
  const data = new Uint8Array(w * h * 3)
  for (let r = 0; r < h; r++) data.set(img.data.subarray(((y + r) * img.width + x) * 3, ((y + r) * img.width + x + w) * 3), r * w * 3)
  return { width: w, height: h, data }
}

/** Averages the pixels that fall into each new one. */
export function resize(img, w, h) {
  const data = new Uint8Array(w * h * 3), sx = img.width / w, sy = img.height / h
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx)), y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy)); let r = 0, g = 0, b = 0, n = 0
    for (let v = y0; v < y1 && v < img.height; v++) for (let u = x0; u < x1 && u < img.width; u++) { const i = (v * img.width + u) * 3; r += img.data[i]; g += img.data[i + 1]; b += img.data[i + 2]; n++ }
    const o = (y * w + x) * 3; data[o] = r / n; data[o + 1] = g / n; data[o + 2] = b / n
  }
  return { width: w, height: h, data }
}

/** Mean difference between two pictures of the stage, 0 to 1, only where the glass is (240 × 120 in the middle of 360 × 420), a little inside its edge. */
export function glassDifference(a, b) {
  let sum = 0, n = 0; const { width: w, height: h } = a
  for (let y = Math.ceil(h * (158 / 420)); y < Math.floor(h * (262 / 420)); y++) for (let x = Math.ceil(w * (76 / 360)); x < Math.floor(w * (284 / 360)); x++) { const i = (y * w + x) * 3; sum += Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]); n += 3 }
  return sum / n / 255
}

/** How much of the picture under the glass a plain see-through tint explains, 0 to 1: after = none × something + a color. */
export function flatness(after, none) {
  const { width: w, height: h } = none; let explained = 0, total = 0
  for (let c = 0; c < 3; c++) {
    let n = 0, sx = 0, sy = 0, xx = 0, yy = 0, xy = 0
    for (let y = Math.ceil(h * (158 / 420)); y < Math.floor(h * (262 / 420)); y += 2) for (let x = Math.ceil(w * (76 / 360)); x < Math.floor(w * (284 / 360)); x++) { const i = (y * w + x) * 3 + c, a = none.data[i], b = after.data[i]; n++; sx += a; sy += b; xx += a * a; yy += b * b; xy += a * b }
    const cov = n * xy - sx * sy, vx = n * xx - sx * sx, vy = n * yy - sy * sy; if (vx) explained += (cov * cov) / vx; total += vy
  }
  return total ? explained / total : 0
}

/*
 * Limits. `strength` is how much the glass changes the backdrop: the difference between a picture with glass and one without.
 * Set on pictures of iOS 26.5 in the simulator, from the Swift and the Blood app (regular glass: strength 0.36). There, glass that
 * came back was the same to the last pixel. Damaged glass was made from the same pictures: the glass faded into `none`, moved, or
 * replaced by a plain tint. Not checked yet: pictures of a real phone, dark mode, and glass that is really broken.
 *   VISIBLE 0.02   below this there was no glass to lose, so nothing can be decided
 *   SAME    0.05   `after` may differ from `before` by 5 % of the strength (or 0.01). Glass at 95 % passes, at 90 % it is `changed`;
 *                  a shift of 2 points passes, one of 4 points does not
 *   LOST    0.20   less than 20 % of the strength is left: the glass is gone
 *   FLAT    0.995  the backdrop shows through sharp and in place, only tinted: no blur and no bending, so the glass is gone too.
 *                  Whole glass gives 0.75, clear glass 0.93, glass faded to 40 % 0.994, a plain tint 1
 * Everything between is `changed`, and `left` says how much of the strength is left.
 */
export const LIMITS = { VISIBLE: 0.02, SAME: 0.05, LOST: 0.2, NOISE: 0.01, FLAT: 0.995 }

export function judgeGlass(before, after, none) {
  const same = (a, b) => Math.abs(a.width - b.width) <= 2 && Math.abs(a.height - b.height) <= 2
  if (!same(before, after) || (none && !same(before, none))) return { verdict: 'unknown', reason: 'the pictures have different sizes' }
  const fit = (p) => (p.width === before.width && p.height === before.height ? p : resize(p, before.width, before.height)); after = fit(after)
  const moved = glassDifference(before, after)
  if (!none) return moved <= LIMITS.NOISE ? { verdict: 'kept', left: null, moved, reason: 'after looks like before' } : { verdict: 'unknown', left: null, moved, reason: 'after differs from before, and there is no picture without glass to compare with' }
  none = fit(none); const strength = glassDifference(before, none), rest = glassDifference(after, none), left = strength ? rest / strength : 0
  const out = { left: +left.toFixed(3), moved: +moved.toFixed(4), strength: +strength.toFixed(4) }
  if (strength < LIMITS.VISIBLE) return { verdict: 'unknown', ...out, reason: 'no glass can be seen in the picture before either' }
  if (moved <= Math.max(LIMITS.NOISE, LIMITS.SAME * strength)) return { verdict: 'kept', ...out }
  if (left < LIMITS.LOST) return { verdict: 'gone', ...out }
  if (flatness(after, none) > LIMITS.FLAT) return { verdict: 'gone', ...out, reason: 'only a plain tint is left, without blur or bending' }
  return { verdict: 'changed', ...out }
}

/** For variants whose name begins with `left`: the glass was taken away, so `after` must be the bare backdrop again. */
export function judgeLeft(before, after, none) {
  const same = (a, b) => Math.abs(a.width - b.width) <= 2 && Math.abs(a.height - b.height) <= 2
  if (!none || !same(before, after) || !same(before, none)) return { verdict: 'unknown', reason: 'the pictures don’t fit together' }
  const fit = (p) => (p.width === before.width && p.height === before.height ? p : resize(p, before.width, before.height)), strength = glassDifference(before, fit(none)), rest = glassDifference(fit(after), fit(none)), out = { left: +(strength ? rest / strength : 0).toFixed(3), strength: +strength.toFixed(4) }
  if (strength < LIMITS.VISIBLE) return { verdict: 'unknown', ...out, reason: 'no glass can be seen in the picture before either' }
  return { verdict: rest <= LIMITS.NOISE ? 'cleared' : 'stuck', ...out }
}
