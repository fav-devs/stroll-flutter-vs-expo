import type { Run } from './model';

export interface Plan { auto?: boolean; only?: string[]; skip?: string[]; relaunch?: boolean }

let base = '';
export const server = () => base;

async function call(path: string, ms: number, body?: unknown, at = base): Promise<Response | null> {
  if (!at) return null;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    return await fetch(at + path, body === undefined ? { signal: stop.signal }
      : { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal });
  } catch { return null; } finally { clearTimeout(timer); }
}

/** Says hello. The address is kept for the rest of the run only if it answered. */
export async function connect(address: string, run: string): Promise<boolean> {
  const at = address.trim().replace(/\/+$/, '');
  const answer = await call('/hello', 1500, { app: 'expo', run }, at);
  base = answer?.ok ? at : '';
  return !!base;
}
export async function plan(): Promise<Plan> {
  try { return (await (await call('/plan?app=expo', 1500))?.json()) ?? {}; } catch { return {}; }
}
export const shot = (body: { run: string; test: string; phase: string; rect: number[]; dpr: number }) => call('/shot', 5000, { app: 'expo', ...body });
export const mark = (run: string, test: string, what: 'start' | 'end') => call('/mark', 300, { app: 'expo', run, test, what });
export const results = (run: Run) => call('/results', 4000, run);
export const log = (text: string) => void call('/log', 1500, { app: 'expo', text });
