import { generator } from '../../core/random';
import { tints } from '../../core/Rows';

export interface Orbit { x: number; y: number; r: number; speed: number; from: number; color: string }
/** Where each square has its circle. */
export function orbits(n: number, w: number, h: number): Orbit[] {
  const next = generator(), part = () => (next() % 10000) / 10000;
  return Array.from({ length: n }, (_, i) => {
    const r = 10 + part() * 40;
    return { r, x: r + 6 + part() * (w - 2 * r - 12), y: r + 6 + part() * (h - 2 * r - 12), speed: 1.5 + part() * 3, from: part() * Math.PI * 2, color: tints[i % tints.length] };
  });
}
