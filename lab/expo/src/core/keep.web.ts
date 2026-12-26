import type { Run } from './model';

const KEY = 'lab:expo', ADDRESS = 'lab:expo:server';

export function savedRuns(): Run[] {
  try { return JSON.parse(localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}

export function saveRun(run: Run) {
  const others = savedRuns().filter((r) => r.run !== run.run);
  localStorage.setItem(KEY, JSON.stringify([...others, run].slice(-5)));
}

export async function shareRun(run: Run) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(run)], { type: 'application/json' }));
  a.download = `${run.run}.json`;
  a.click();
}

export function loadAddress(): string { return localStorage.getItem(ADDRESS) ?? ''; }
export function saveAddress(text: string) { localStorage.setItem(ADDRESS, text); }
