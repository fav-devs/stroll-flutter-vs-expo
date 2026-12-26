export const why: { file?: string; sql?: string; secret?: string } = {
  file: typeof navigator !== 'undefined' && navigator.storage && 'getDirectory' in navigator.storage ? undefined : 'expo-file-system has no web version, and the browser’s own file store is only there on https or localhost',
  sql: 'expo-sqlite in a browser needs SharedArrayBuffer. A browser gives that only to pages whose server sends the COOP and COEP headers, and a plain web server does not',
  secret: 'a browser has no keychain: expo-secure-store is an empty module on the web',
};
export const fileNotes = 'The browser’s own file store (OPFS), because expo-file-system has no web version';
export async function fileRound(data: Uint8Array): Promise<{ write: number; read: number; back: Uint8Array }> {
  const root = await navigator.storage.getDirectory();
  const start = performance.now();
  const file = await root.getFileHandle('lab.bin', { create: true }), out = await file.createWritable();
  await out.write(data as Uint8Array<ArrayBuffer>);
  await out.close();
  const mid = performance.now(), back = new Uint8Array(await (await file.getFile()).arrayBuffer()), end = performance.now();
  await root.removeEntry('lab.bin');
  return { write: mid - start, read: end - mid, back };
}
export const otherKeys = (_: number) => '';
export async function sql(..._: unknown[]) { throw new Error('no database'); }
export async function secretRound(_: string) { throw new Error('no keychain'); }
