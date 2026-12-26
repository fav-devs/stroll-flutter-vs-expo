import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { openDatabaseSync } from 'expo-sqlite';
import Storage from 'expo-sqlite/kv-store';
import { v } from '../../core/facts';
import type { T } from '../../core/T';

export const why: { file?: string; sql?: string; secret?: string } = {};
export const fileNotes = `File of ${v('expo-file-system')}, with write and bytes`;
/** Writes and reads one file in one piece. */
export async function fileRound(data: Uint8Array): Promise<{ write: number; read: number; back: Uint8Array }> {
  const file = new File(Paths.cache, 'lab.bin');
  const start = performance.now();
  file.write(data);
  const mid = performance.now(), back = await file.bytes(), end = performance.now();
  file.delete();
  return { write: mid - start, read: end - mid, back };
}

/** The same keys in the store that comes with expo-sqlite, as a second number for the notes. */
export function otherKeys(count: number): string {
  let start = performance.now();
  for (let i = 0; i < count; i++) Storage.setItemSync(`k${i}`, `value ${i}`);
  const write = performance.now() - start;
  start = performance.now();
  for (let i = 0; i < count; i++) if (Storage.getItemSync(`k${i}`) !== `value ${i}`) throw new Error('kv-store gave a wrong value');
  const read = performance.now() - start;
  for (let i = 0; i < count; i++) Storage.removeItemSync(`k${i}`);
  return `expo-sqlite/kv-store with its sync calls: ${write.toFixed(1)} ms to write, ${read.toFixed(1)} ms to read`;
}

export async function sql(t: T, rows: { name: string; score: number }[], sum: number) {
  const db = openDatabaseSync('lab.db');
  try {
    db.execSync('DROP TABLE IF EXISTS people; CREATE TABLE people (id INTEGER PRIMARY KEY, name TEXT NOT NULL, score INTEGER NOT NULL); CREATE INDEX by_name ON people (name);');
    let start = performance.now();
    db.withTransactionSync(() => {
      const put = db.prepareSync('INSERT INTO people (name, score) VALUES (?, ?)');
      try { for (const r of rows) put.executeSync(r.name, r.score); } finally { put.finalizeSync(); }
    });
    t.sample('insert_ms', performance.now() - start);
    start = performance.now();
    const find = db.prepareSync('SELECT score FROM people WHERE name = ?');
    try {
      for (let i = 0; i < 200; i++) { const r = rows[(i * 24) % rows.length]; if (find.executeSync<{ score: number }>(r.name).getFirstSync()?.score !== r.score) throw new Error(`row ${r.name} is wrong`); }
    } finally { find.finalizeSync(); }
    t.sample('find_ms', performance.now() - start);
    start = performance.now();
    const total = db.getFirstSync<{ n: number; s: number }>('SELECT COUNT(*) AS n, SUM(score) AS s FROM people');
    t.sample('sum_ms', performance.now() - start);
    if (total?.n !== rows.length || total.s !== sum) throw new Error(`${total?.n} rows with the sum ${total?.s}, not ${rows.length} with ${sum}`);
  } finally { db.closeSync(); }
}

export async function secretRound(value: string) {
  await SecureStore.setItemAsync('lab', value);
  if (await SecureStore.getItemAsync('lab') !== value) throw new Error('the secret is not the same');
  await SecureStore.deleteItemAsync('lab');
  if (await SecureStore.getItemAsync('lab') !== null) throw new Error('the secret is still there');
}
