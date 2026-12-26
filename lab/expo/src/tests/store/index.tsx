import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ComponentType } from 'react';
import { v, web } from '../../core/facts';
import type { Defs } from '../../core/model';
import { generator } from '../../core/random';
import { useScript, type T } from '../../core/T';
import { Center, Txt } from '../../core/ui';
import { fileNotes, fileRound, otherKeys, secretRound, sql, why } from './kit';

async function keys(t: T) {
  const names = Array.from({ length: 500 }, (_, i) => `lab.${i}`);
  try {
    for (let round = 0; round < 5; round++) {
      let start = performance.now();
      for (let i = 0; i < 500; i++) await AsyncStorage.setItem(names[i], `value ${round} ${i}`);
      t.sample('write_ms', performance.now() - start);
      start = performance.now();
      for (let i = 0; i < 500; i++) if (await AsyncStorage.getItem(names[i]) !== `value ${round} ${i}`) throw new Error(`key ${i} is wrong`);
      t.sample('read_ms', performance.now() - start);
      await t.rest();
    }
  } finally { await AsyncStorage.multiRemove(names); }
  const other = otherKeys(500);
  if (other) t.note(other);
}
async function file(t: T) {
  const data = new Uint8Array(10 * 1024 * 1024);
  for (let i = 0; i < data.length; i++) data[i] = (i * 31) ^ (i >> 8);
  for (let i = 0; i < 5; i++) {
    await t.rest();
    const { write, read, back } = await fileRound(data);
    t.sample('write_ms', write); t.sample('read_ms', read);
    if (back.length !== data.length) throw new Error(`${back.length} bytes came back, not ${data.length}`);
    for (let k = 0; k < data.length; k++) if (back[k] !== data[k]) throw new Error(`byte ${k} is wrong`);
  }
}
async function database(t: T) {
  const next = generator(), rows = Array.from({ length: 5000 }, (_, i) => ({ name: `person ${i}`, score: next() % 1000 }));
  const sum = rows.reduce((a, r) => a + r.score, 0);
  for (let i = 0; i < 5; i++) { await t.rest(); await sql(t, rows, sum); }
}
async function secret(t: T) {
  for (let i = 0; i < 20; i++) { const start = performance.now(); await secretRound(`secret ${i}`); t.sample('round_ms', performance.now() - start); }
}
async function kept(t: T) {
  const last = await AsyncStorage.getItem('lab.keep');
  await AsyncStorage.setItem('lab.keep', t.run);
  if (!last || last === t.run) {
    if (!t.relaunched) t.skip('nothing was stored yet: open the app again');
    t.metric('kept', 0);
    throw new Error('the last run was not found after the restart');
  }
  t.metric('kept', 1);
  t.note(`Found ${last}`);
}
const page = (script: (t: T) => Promise<void>): ComponentType => function Shelf() { useScript(script); return <Center><Txt dim>Writing and reading…</Txt></Center>; };

const kv = `${v('@react-native-async-storage/async-storage')}, ${web ? 'which is localStorage in a browser' : 'one awaited call for each key'}`;
export const store: Defs = {
  'store.keys': { how: 'library', Page: page(keys), notes: kv },
  'store.file': { how: web ? 'system' : 'library', Page: page(file), notes: fileNotes, unsupported: why.file },
  'store.sql': { how: 'library', Page: page(database), notes: `${v('expo-sqlite')}, prepared statements with the sync calls on the JavaScript thread. 5 rounds with a new table`, unsupported: why.sql },
  'store.secret': { how: 'library', Page: page(secret), notes: `${v('expo-secure-store')}: the keychain. One round is write, read, delete and a look that it is gone`, unsupported: why.secret },
  'store.keep': { how: 'library', Page: page(kept), notes: kv },
};
