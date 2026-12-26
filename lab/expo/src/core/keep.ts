import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { Run } from './model';

const folder = new Directory(Paths.document, 'lab');
const settings = new File(folder, 'settings', 'server.txt');

export function saveRun(run: Run) {
  folder.create({ intermediates: true, idempotent: true });
  new File(folder, `${run.run}.json`).write(JSON.stringify(run));
}

export function savedRuns(): Run[] {
  if (!folder.exists) return [];
  const runs: Run[] = [];
  for (const f of folder.list()) {
    if (!(f instanceof File) || !f.name.endsWith('.json')) continue;
    try { runs.push(JSON.parse(f.textSync())); } catch { /* cut off by a crash */ }
  }
  return runs.sort((a, b) => a.started.localeCompare(b.started));
}

export async function shareRun(run: Run) {
  saveRun(run);
  await Sharing.shareAsync(new File(folder, `${run.run}.json`).uri, { mimeType: 'application/json', UTI: 'public.json' });
}

export function loadAddress(): string { return settings.exists ? settings.textSync() : ''; }
export function saveAddress(text: string) {
  new Directory(folder, 'settings').create({ intermediates: true, idempotent: true });
  settings.write(text);
}
