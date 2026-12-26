import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { start } from '../server.mjs'
import { encodePng } from '../../engine/glass.mjs'
import { syntheticRun } from '../../engine/test/synthetic.mjs'

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lab-collector-')), site = path.join(tmp, 'site'), out = path.join(tmp, 'out'); fs.mkdirSync(site)
fs.writeFileSync(path.join(site, 'index.html'), '<h1>synthetic site</h1>'); fs.writeFileSync(path.join(site, 'a.wasm'), Buffer.from([0, 97, 115, 109])); fs.writeFileSync(path.join(site, 'big.js'), '// x\n'.repeat(1000)); fs.writeFileSync(path.join(tmp, 'secret.txt'), 'secret'); fs.symlinkSync(path.join(tmp, 'secret.txt'), path.join(site, 'link.txt'))
const c = await start({ port: 0, host: '127.0.0.1', out, quiet: true, shots: 'cmd', static: { flutter: site }, auto: true, only: ['net', 'work.sort'], skip: ['net.stop'], pidOf: 'node' })
test.after(async () => { await c.close(); fs.rmSync(tmp, { recursive: true, force: true }) })
const get = (p, o) => fetch(c.url + p, o), post = (p, body, o) => get(p, { method: 'POST', body: typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body), ...o })
/** fetch tidies addresses up, so the nasty ones go straight through a socket. */
const raw = (line) => new Promise((done) => { const s = net.connect(c.port, '127.0.0.1', () => s.write(`GET ${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`)); let t = ''; s.on('data', (d) => (t += d)); s.on('close', () => done(t)); s.on('error', () => done(t)) })
const app = 'flutter', run = 'flutter-synthetic-1'

test('hello, launch, plan and status', async () => {
  await post('/launch', { app }); await new Promise((r) => setTimeout(r, 60)); const h = await (await post('/hello', { app, run })).json(); assert.ok(h.start_ms >= 50 && h.start_ms < 1000)
  assert.equal((await (await post('/hello', { app, run })).json()).start_ms, null)
  assert.deepEqual(await (await get('/plan?app=flutter')).json(), { auto: true, only: ['net', 'work.sort'], skip: ['net.stop'], relaunch: false })
  assert.equal((await (await post('/plan', { only: ['store.keep'], relaunch: true })).json()).relaunch, true); assert.equal((await post('/plan', { only: ['nope'] })).status, 400)
  const s = await (await get('/status')).json(); assert.equal(s.apps.flutter.run, run); assert.equal(s.apps.flutter.hellos, 2)
})
test('results, log, mark and the runner’s own numbers are kept', async () => {
  const r = { ...syntheticRun('flutter'), run }; assert.equal((await post('/results', r)).status, 200); const dir = path.join(out, app, run)
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dir, 'run.json'))), r); assert.equal((await (await get('/status')).json()).apps.flutter.done, true)
  assert.equal((await post('/log', { app, text: 'hi' })).status, 200); assert.match(fs.readFileSync(path.join(out, app, 'log.jsonl'), 'utf8'), /"hi"/)
  for (const what of ['start', 'end']) assert.equal((await post('/mark', { app, run, test: 'work.sort', what })).status, 200)
  const marks = fs.readFileSync(path.join(dir, 'marks.jsonl'), 'utf8').trim().split('\n').map(JSON.parse); assert.deepEqual(marks.map((m) => m.what), ['start', 'end']); assert.ok(marks[1].t >= marks[0].t)
  assert.equal((await post('/runner', { app, run, test: { id: 'life.start', status: 'pass', samples: { ms: [1, 2] } } })).status, 200); assert.equal(JSON.parse(fs.readFileSync(path.join(dir, 'runner.json')))[0].id, 'life.start'); assert.equal((await post('/runner', { app, run, test: { id: 'work.sort' } })).status, 400)
  assert.equal(fs.existsSync(path.join(dir, 'host.json')), false)
})
test('--resume: an app opened again goes on after the test it hung in', async () => {
  const d = await start({ port: 0, host: '127.0.0.1', out: path.join(tmp, 'again'), quiet: true, resume: true, auto: true, only: ['work'] }), call = async (p, b) => (await fetch(d.url + p, b && { method: 'POST', body: JSON.stringify(b) })).json(), a = { app: 'blood' }, plan = () => call('/plan?app=blood')
  try {
    await call('/hello', { ...a, run: 'r1' }); assert.deepEqual((await plan()).skip, []); await call('/results', { ...a, run: 'r1', tests: [{ id: 'work.primes' }] }); await call('/mark', { ...a, run: 'r1', test: 'work.matrix', what: 'start' })
    await call('/hello', { ...a, run: 'r2' }); assert.deepEqual((await plan()).skip, ['work.primes', 'work.matrix']); await call('/hello', { ...a, run: 'r3' }); assert.deepEqual((await plan()).skip, ['work.primes', 'work.matrix', 'work.sort'])
    await call('/results', { ...a, run: 'r3', tests: [{ id: 'work.text' }] }); await call('/hello', { ...a, run: 'r3b' }); assert.deepEqual((await plan()).skip, ['work.primes', 'work.text', 'work.matrix', 'work.sort']) // it got on, so nothing new is blamed
    await call('/results', { ...a, run: 'r3b', tests: [{ id: 'work.bridge' }], done: true }); await call('/hello', { ...a, run: 'r4' }); assert.deepEqual((await plan()).skip, [])
  } finally { await d.close() }
})
test('processor time and memory of another process', async () => {
  const program = path.join(tmp, 'labsyntheticload'); fs.copyFileSync(process.execPath, program); fs.chmodSync(program, 0o755); const kid = spawn(program, ['-e', 'for(;;);']); const { processUse } = await import('../server.mjs'); await new Promise((r) => setTimeout(r, 300))
  try { const a = await processUse('labsyntheticload'); await new Promise((r) => setTimeout(r, 700)); const b = await processUse('labsyntheticload'); assert.ok(a.rss_mb > 0); assert.ok(b.cpu_s - a.cpu_s > 0.2, JSON.stringify([a, b])) } finally { kid.kill('SIGKILL') }
  assert.equal(await processUse('no such program anywhere'), null)
})
test('a script supplies the pictures', async () => {
  const png = encodePng({ width: 2, height: 2, data: new Uint8Array(12) }), ask = post('/shot', { app, run, test: 'glass.still', phase: 'none', rect: [1, 2, 3, 4], dpr: 2 })
  const job = await (await get('/shots/next')).json(); assert.deepEqual([job.app, job.test, job.phase, job.rect, job.dpr], [app, 'glass.still', 'none', [1, 2, 3, 4], 2])
  assert.equal((await post(`/shots/done?id=${job.id}`, 'no picture')).status, 400); assert.equal((await post('/shots/done?id=999', png)).status, 410); assert.equal((await post(`/shots/done?id=${job.id}&cropped=1`, png)).status, 200)
  assert.deepEqual(await (await ask).json(), { ok: true }); const f = path.join(out, app, run, 'shots/glass.still.none'); assert.deepEqual(fs.readFileSync(f + '.png'), png); assert.equal(JSON.parse(fs.readFileSync(f + '.json')).cropped, true)
})
test('variants: pictures and marks are taken, --resume never skips one', async () => {
  const d = await start({ port: 0, host: '127.0.0.1', out: path.join(tmp, 'variants'), quiet: true, resume: true, auto: true, only: ['glass.still', 'glass.move'], shots: 'cmd' }), a = { app: 'swift' }, call = (p, b) => fetch(d.url + p, b && { method: 'POST', body: JSON.stringify(b) })
  try {
    await call('/hello', { ...a, run: 'v1' }); await call('/plan?app=swift')
    for (const [test, phase] of [['glass.move', 'after@swiftui'], ['glass.move@swiftui', 'before']]) { const ask = call('/shot', { ...a, run: 'v1', test, phase }), job = await (await call('/shots/next')).json(); assert.equal(job.test, 'glass.move'); assert.match(job.phase, /^(after|before)@swiftui$/); await fetch(`${d.url}/shots/done?id=${job.id}`, { method: 'POST', body: encodePng({ width: 1, height: 1, data: new Uint8Array(3) }) }); assert.equal((await (await ask).json()).ok, true) }
    assert.deepEqual(fs.readdirSync(path.join(d.out, 'swift/v1/shots')).filter((f) => f.endsWith('png')).sort(), ['glass.move.after@swiftui.png', 'glass.move.before@swiftui.png'])
    for (const bad of ['after@', 'after@a@b', 'after@../x', '@x']) assert.equal((await call('/shot', { ...a, run: 'v1', test: 'glass.move', phase: bad })).status, 400, bad); for (const bad of ['nope@swiftui', 'glass.move@../x', 'glass.move@a@b']) assert.equal((await call('/mark', { ...a, run: 'v1', test: bad, what: 'start' })).status, 400, bad)
    await call('/results', { ...a, run: 'v1', tests: [{ id: 'glass.still' }, { id: 'glass.still@swiftui' }] }); assert.equal((await call('/mark', { ...a, run: 'v1', test: 'glass.still@coreanimation', what: 'start' })).status, 200)
    await call('/hello', { ...a, run: 'v2' }); assert.deepEqual((await (await call('/plan?app=swift')).json()).skip, ['glass.still'])
  } finally { await d.close() }
})
test('without a picture /shot still answers within 5 s', async () => { const t = Date.now(), r = await (await post('/shot', { app, run, test: 'glass.still', phase: 'clear' })).json(); assert.equal(r.ok, false); assert.ok(r.reason); assert.ok(Date.now() - t < 5000) })

test('names from outside never leave the results folder', async () => {
  const count = () => fs.readdirSync(tmp).length, before = count()
  for (const bad of ['../x', '..', 'a/b', '/etc', 'A', '', 'x'.repeat(99), 7, null]) assert.equal((await post('/hello', { app: bad, run })).status, 400, String(bad))
  for (const bad of ['../../x', '..', 'a/b', 'a\\b', '.hidden', 'a\0b', '']) { assert.equal((await post('/results', { app, run: bad, tests: [] })).status, 400, bad); assert.equal((await post('/shot', { app, run: bad, test: 'glass.still', phase: 'none' })).status, 400) }
  assert.equal((await post('/shot', { app, run, test: '../../x', phase: 'none' })).status, 400); assert.equal((await post('/shot', { app, run, test: 'glass.still', phase: '../x' })).status, 400); assert.equal((await post('/mark', { app, run, test: '../x', what: 'start' })).status, 400)
  assert.equal(count(), before)
})
test('web builds: types, gzip, inside routes, and nothing outside the folder', async () => {
  assert.match(await (await get('/app/flutter/')).text(), /synthetic site/); assert.equal((await get('/app/flutter', { redirect: 'manual' })).headers.get('location'), '/app/flutter/'); assert.match(await (await get('/app/flutter/some/route')).text(), /synthetic site/)
  assert.equal((await get('/app/flutter/a.wasm')).headers.get('content-type'), 'application/wasm'); assert.equal((await get('/app/flutter/none.js')).status, 404); assert.equal((await get('/app/other/')).status, 404)
  const js = await get('/app/flutter/big.js'); assert.equal(js.headers.get('content-encoding'), 'gzip'); assert.equal((await js.text()).length, 5000)
  assert.match(await raw('/app/flutter//etc/passwd'), /synthetic site/)
  for (const p of ['/app/flutter/../../secret.txt', '/app/flutter/%2e%2e/secret.txt', '/app/flutter/..%2fsecret.txt', '/app/flutter/%2e%2e%2f%2e%2e%2fsecret.txt', '/app/flutter/..\\secret.txt', '/app/flutter/link.txt', '/img/../server.mjs', '/img/..%2f..%2fserver.mjs', '/img/thumb/..%2f..%2f..%2fserver.mjs', '/%', '/a%00b']) { const t = await raw(p); assert.match(t, /^HTTP\/1.1 (400|404)/, p); assert.ok(!t.includes('\r\nsecret') && !t.includes('root:') && !t.includes('createServer'), p) }
})
test('too much, or not JSON, is refused', async () => {
  assert.equal((await post('/hello', '{')).status, 400); assert.equal((await post('/hello', '[]')).status, 400)
  const big = await post('/hello', 'x'.repeat(200000)).catch(() => ({ status: 413 })); assert.equal(big.status, 413)
  const huge = await post('/net/upload', Buffer.alloc((32 << 20) + 1)).catch(() => ({ status: 413 })); assert.equal(huge.status, 413)
  assert.equal((await get('/net/json?n=9999999')).status, 400); assert.equal((await get('/net/delay?ms=1e9')).status, 400); assert.equal((await get('/nothing')).status, 404)
})
test('any page may read the answers', async () => {
  const r = await get('/net/json?n=1'); assert.equal(r.headers.get('access-control-allow-origin'), '*'); assert.equal(r.headers.get('timing-allow-origin'), '*'); assert.equal(r.headers.get('cache-control'), 'no-store')
  const o = await get('/results', { method: 'OPTIONS', headers: { 'access-control-request-headers': 'content-type' } }); assert.equal(o.status, 204); assert.equal(o.headers.get('access-control-allow-headers'), 'content-type')
})
test('pictures and film', async () => {
  const size = (b) => { for (let i = 2; i < b.length;) { const m = b[i + 1], n = b.readUInt16BE(i + 2); if (m >= 0xc0 && m <= 0xc2) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)]; i += 2 + n } }, bytes = async (p) => Buffer.from(await (await get(p)).arrayBuffer())
  assert.deepEqual(size(await bytes('/img/big.jpg?x=1')), [4000, 3000])
  const seen = new Set(); for (let i = 0; i < 100; i++) seen.add(createHash('md5').update(await bytes(`/img/thumb/${i}.jpg`)).digest('hex')); assert.equal(seen.size, 100)
  for (const [f, w, h] of [['rings', 1600, 1600], ['ramp', 1200, 300], ['p3', 800, 400]]) { const b = await bytes(`/img/${f}.png`); assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20)], [w, h]) }
  assert.ok((await bytes('/img/p3.png')).includes('iCCP'))
  const start = { jpg: 'ffd8ff', jpeg: 'ffd8ff', png: '89504e47', gif: '47494638', webp: '52494646', svg: '3c737667' }, brand = { avif: 'avif', heic: 'heic' }
  for (const [e, h] of Object.entries(start)) assert.equal((await bytes(`/img/sample.${e}`)).toString('hex').slice(0, h.length), h, e)
  for (const [e, b] of Object.entries(brand)) assert.equal((await bytes(`/img/sample.${e}`)).toString('latin1', 8, 12), b, e)
  const r = await get('/img/clip.mp4', { headers: { range: 'bytes=4-7' } }); assert.equal(r.status, 206); assert.equal(await r.text(), 'ftyp'); assert.match(r.headers.get('content-range'), /^bytes 4-7\/\d+$/)
  assert.equal((await get('/img/clip.mp4', { headers: { range: 'bytes=99999999-' } })).status, 416); assert.equal((await get('/img/clip.mp4', { headers: { range: 'bytes=-10' } })).headers.get('content-length'), '10'); assert.match(await (await get('/page')).text(), /<h1>/)
})
test('network: json, status, broken, upload, delay, stream', async () => {
  const a = await (await get('/net/json?n=20000')).text(); assert.ok(a.length > 4.5e6 && a.length < 5.5e6); const j = JSON.parse(a); assert.equal(j.items.length, 20000); assert.equal(j.items[19999].id, 20000); assert.equal(a, await (await get('/net/json?n=20000')).text())
  for (const code of [404, 500, 204]) assert.equal((await get(`/net/status?code=${code}`)).status, code); assert.equal((await get('/net/status?code=100')).status, 400)
  await assert.rejects((await get('/net/broken')).json(), SyntaxError)
  const data = randomBytes(5 << 20); assert.deepEqual(await (await post('/net/upload', data)).json(), { bytes: data.length, sha256: createHash('sha256').update(data).digest('hex') })
  const t = performance.now(); await (await get('/net/delay?ms=120')).json(); assert.ok(performance.now() - t >= 115)
  const times = []; let text = ''; for await (const d of (await get('/net/stream')).body) { times.push(performance.now()); text += Buffer.from(d) } assert.ok(times.length >= 18, String(times.length)); assert.ok(times.at(-1) - times[0] > 850); assert.deepEqual(text.trim().split('\n').map((l) => JSON.parse(l).part), Array.from({ length: 20 }, (_, i) => i + 1))
})
test('a cancelled request is counted, a finished one is not', async () => {
  const count = async () => (await (await get('/net/aborted')).json()).count, before = await count(), stop = new AbortController(); setTimeout(() => stop.abort(), 100)
  await assert.rejects(get('/net/delay?ms=5000', { signal: stop.signal })); await new Promise((r) => setTimeout(r, 100)); assert.equal(await count(), before + 1); await (await get('/net/delay?ms=1')).text(); assert.equal(await count(), before + 1)
})
test('WebSocket: echoes of every size, text and binary, and too big ones closed', async () => {
  const ws = new WebSocket(c.url.replace('http', 'ws') + '/net/ws'); ws.binaryType = 'arraybuffer'; await new Promise((r, f) => { ws.onopen = r; ws.onerror = f })
  const echo = (m) => new Promise((r) => { ws.onmessage = (e) => r(e.data); ws.send(m) })
  for (let i = 0; i < 200; i++) assert.equal(await echo('echo ' + i), 'echo ' + i)
  for (const n of [0, 125, 126, 65535, 65536, 500000]) assert.equal(await echo('ä'.repeat(n / 2 | 0)), 'ä'.repeat(n / 2 | 0)); assert.deepEqual(new Uint8Array(await echo(new Uint8Array([1, 2, 255]))), new Uint8Array([1, 2, 255]))
  const closed = new Promise((r) => (ws.onclose = (e) => r(e.code))); ws.send('x'.repeat(1100000)); assert.equal(await closed, 1009)
  assert.match(await new Promise((done) => { const s = net.connect(c.port, '127.0.0.1', () => s.write('GET /other HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: eA==\r\n\r\n')); s.on('data', (d) => done(String(d))) }), /^HTTP\/1.1 400/)
})
test('WebSocket: a message in two pieces with a ping between, sent byte by byte', async () => {
  const s = net.connect(c.port, '127.0.0.1'); await new Promise((r) => s.once('connect', r)); let got = Buffer.alloc(0); s.on('data', (d) => (got = Buffer.concat([got, d]))); s.write('GET /net/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n')
  await new Promise((r) => setTimeout(r, 50)); assert.match(String(got), /s3pPLMBiTxaQ9kYGzzhZRbK\+xOo=/); got = Buffer.alloc(0)
  const f = (head, text) => Buffer.from([head, 0x80 | text.length, 1, 2, 3, 4, ...Buffer.from(text).map((b, i) => b ^ [1, 2, 3, 4][i & 3])])
  for (const b of Buffer.concat([f(0x01, 'he'), f(0x89, 'p'), f(0x80, 'llo')])) { s.write(Buffer.from([b])); await new Promise((r) => setTimeout(r, 1)) } await new Promise((r) => setTimeout(r, 50))
  assert.deepEqual(got, Buffer.from([0x8a, 1, 112, 0x81, 5, ...Buffer.from('hello')])); s.destroy()
})
test('the command line says what it doesn’t know', () => { const s = (...a) => spawnSync(process.execPath, [path.join(import.meta.dirname, '../server.mjs'), ...a], { encoding: 'utf8' }); for (const a of [['--nope'], ['--shots', 'film'], ['--only', 'nope'], ['--static', 'flutter=/no/such'], ['--port', 'x']]) { const r = s(...a); assert.equal(r.status, 1, a.join(' ')); assert.ok(r.stderr.trim()) } })
