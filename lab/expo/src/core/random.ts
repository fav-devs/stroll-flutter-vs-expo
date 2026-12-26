/** The shared generator of SPEC.md. */
export function generator(seed = 1) {
  let s = seed;
  return () => { s = (s * 48271) % 2147483647; return s; };
}
export function numbers(n: number): number[] {
  const next = generator();
  return Array.from({ length: n }, next);
}
