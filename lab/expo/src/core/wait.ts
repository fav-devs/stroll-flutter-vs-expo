export const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
export const frame = () => new Promise<number>((done) => requestAnimationFrame(done));
export const frames = async (n: number) => { for (let i = 0; i < n; i++) await frame(); };

export function within<R>(ms: number, work: Promise<R>, what: string): Promise<R> {
  return new Promise((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`${what} took longer than ${ms} ms`)), ms);
    work.then((r) => { clearTimeout(timer); done(r); }, (e) => { clearTimeout(timer); fail(e); });
  });
}
export const say = (e: unknown) => (e instanceof Error ? e.message || e.name : String(e));
