/** Counts primes. It is a worklet, so that it can also run on another thread. */
export function primes(): number {
  'worklet';
  const n = 2000000, sieve = new Uint8Array(n);
  let count = 0;
  for (let i = 2; i < n; i++) {
    if (sieve[i]) continue;
    count++;
    for (let j = i * i; j < n; j += i) sieve[j] = 1;
  }
  return count;
}
const N = 160, left = (i: number) => (i % 97) + 0.5, right = (i: number) => (i % 89) - 0.25;
export function matrices() {
  const a = new Float64Array(N * N), b = new Float64Array(N * N);
  for (let i = 0; i < N * N; i++) { a[i] = left(i); b[i] = right(i); }
  return { a, b };
}
export function multiply(a: Float64Array, b: Float64Array): Float64Array {
  const n = N, c = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let sum = 0;
    for (let k = 0; k < n; k++) sum += a[i * n + k] * b[k * n + j];
    c[i * n + j] = sum;
  }
  return c;
}
/** The last number of the product, worked out without the matrices. */
export function lastOfProduct(): number {
  let sum = 0;
  for (let k = 0; k < N; k++) sum += left((N - 1) * N + k) * right(k * N + N - 1);
  return sum;
}
