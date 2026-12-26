// Puts the results in docs/lab/: the page that sums them up and the two full reports.
//   node lab/publish.mjs --iphone <report> --browser <report> --pictures <results> --old-glass <results>
// The reports are folders made by lab/engine/run.mjs, and every number on the page comes from there.
// The results are the folders the reports were made from, with the uncut pictures.
// Needs python3 with Pillow, for the pictures.
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url)), out = path.join(here, '../docs/lab')
const arg = (n) => { const i = process.argv.indexOf(`--${n}`); if (i < 0) throw new Error(`Give --${n} <folder>`); return path.resolve(process.argv[i + 1]) }
const from = { iphone: arg('iphone'), browser: arg('browser') }, pictures = arg('pictures'), old = arg('old-glass')
const NAMES = { swift: 'Swift', flutter: 'Flutter', expo: 'Expo', blood: 'Blood' }

function csv(file) {
  const rows = [[]]; let cell = '', open = false
  for (const c of fs.readFileSync(file, 'utf8')) {
    if (c === '"') open = !open
    else if (!open && (c === ',' || c === '\n')) { rows.at(-1).push(cell); cell = ''; if (c === '\n') rows.push([]) }
    else cell += c
  }
  const [head, ...rest] = rows.filter((r) => r.length > 1)
  return rest.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])))
}
const data = Object.fromEntries(Object.entries(from).map(([k, dir]) => [k, csv(path.join(dir, 'summary.csv'))]))
const find = (place, test, number, app, variant = '') => data[place].find((r) => r.test === test && r.number === number && r.app === app && r.variant === variant)
const show = (r) => {
  if (!r?.value) return null
  const v = +r.value, digits = Math.abs(v) >= 100 || Number.isInteger(v) ? 0 : Math.abs(v) >= 10 ? 1 : 2
  return `${v.toFixed(digits).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${{ '': '', '%': ' %' }[r.unit] ?? ` ${r.unit}`}`
}

const ROWS = {
  iphone: [
    ['Smoothness, frames a second (60 is the most this screen shows)'],
    ['36 pieces of glass over a moving picture', 'glass.many', 'fps@36'],
    ['Scrolling 2,000 rows', 'motion.list', 'fps@all'],
    ['1,000 moving views', 'motion.views', 'fps@1000'],
    ['2,500 moving views', 'motion.views', 'fps@2500'],
    ['2,500 squares, the fastest way each has', 'motion.canvas', 'fps@2500'],
    ['200 numbers that change every frame', 'motion.text', 'fps@all'],
    ['3,000 particles', 'gpu.particles', 'fps@all'],
    ['12 shared elements at once', 'share.many', 'fps@all'],
    ['While the app itself is working', 'motion.busy', 'fps@all'],
    ['Longest freeze'],
    ['Pushing a screen', 'share.push', 'freeze'],
    ['Animation while a 5 MB answer arrives', 'net.smooth', 'freeze'],
    ['Data'],
    ['A small request', 'net.small', 'each_ms'],
    ['Getting 5 MB as text', 'net.big', 'text_ms'],
    ['Reading that text into objects', 'net.big', 'parse_ms'],
    ['Uploading 5 MB', 'net.up', 'up_ms'],
    ['Reading 500 saved values', 'store.keys', 'read_ms'],
    ['Reading a 10 MB file', 'store.file', 'read_ms'],
    ['Adding 5,000 rows to a database', 'store.sql', 'insert_ms'],
    ['Computing'],
    ['Finding prime numbers', 'work.primes', 'ms'],
    ['Sorting 200,000 numbers', 'work.sort', 'ms'],
    ['Multiplying matrices', 'work.matrix', 'ms'],
    ['Making 50 native switches', 'ui.mount', 'mount_ms'],
    ['The app'],
    ['Size', 'life.size', 'mb'],
    ['Memory after every test', 'life.memory', 'end_mb'],
  ],
  browser: [
    ['Opening the page', 'life.start', 'ms'], ['Download', 'life.size', 'mb'],
    ['2,500 moving views', 'motion.views', 'fps@2500'], ['Animation while a 5 MB answer arrives, longest freeze', 'net.smooth', 'freeze'],
    ['Getting 5 MB as text', 'net.big', 'text_ms'], ['Reading that text into objects', 'net.big', 'parse_ms'],
    ['Reading 500 saved values', 'store.keys', 'read_ms'], ['Reading a 10 MB file', 'store.file', 'read_ms'],
    ['Finding prime numbers', 'work.primes', 'ms'], ['Sorting 200,000 numbers', 'work.sort', 'ms'], ['Multiplying matrices', 'work.matrix', 'ms'],
    ['A 12-megapixel picture', 'image.decode', 'show_ms'],
  ],
}
const table = (place, apps) => `<div class="scroll" tabindex="0" role="region" aria-label="${place === 'iphone' ? 'iPhone simulator' : 'Browser'} numbers"><table><thead><tr><th></th>${apps.map((a) => `<th>${NAMES[a]}</th>`).join('')}</tr></thead><tbody>${ROWS[place].map(([label, test, number]) => {
  if (!test) return `<tr class="part"><th colspan="${apps.length + 1}">${label}</th></tr>`
  return `<tr><th>${label}</th>${apps.map((a) => { const r = find(place, test, number, a), v = show(r); return `<td${r?.verdict === 'best' ? ' class="best"' : ''}>${v ?? '–'}${r?.verdict === 'best' ? '<span class="tick" aria-label="best"> ✓</span>' : ''}</td>` }).join('')}</tr>`
}).join('')}</tbody></table></div>`

const bars = (place, title, test, number, apps, note) => {
  const rows = apps.map((a) => [a, find(place, test, number, a)]).filter(([, r]) => r?.value), most = Math.max(...rows.map(([, r]) => +r.value))
  return `<div><h3>${title}</h3><div class="bars">${rows.map(([a, r]) => `<div class="bar ${a}"><b>${NAMES[a]}</b><span><i style="width:${Math.max(1, 100 * r.value / most).toFixed(1)}%"></i></span>${show(r)}</div>`).join('')}</div><small>${note}</small></div>`
}

const shotsOf = (dir) => { const found = {}, walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, f.name); if (f.isDirectory()) walk(p); else if (f.name.endsWith('.png')) (found[f.name] ??= []).push(p) } }; walk(dir); return found }
const jobs = []
/** One picture as WebP. `box` is left, top, right, bottom in parts of the picture. */
const picture = (src, name, width, box = null) => { if (!src) throw new Error(`No picture for ${name}`); jobs.push([src, path.join(out, name), width, box]); return name }

fs.mkdirSync(out, { recursive: true })
for (const d of ['iphone', 'browser', 'media']) fs.rmSync(path.join(out, d), { recursive: true, force: true })
for (const [place, dir] of Object.entries(from)) {
  const to = path.join(out, place); fs.mkdirSync(to, { recursive: true })
  for (const f of ['summary.json', 'summary.csv', 'runs.json']) fs.copyFileSync(path.join(dir, f), path.join(to, f))
  fs.writeFileSync(path.join(to, 'index.html'), fs.readFileSync(path.join(dir, 'index.html'), 'utf8').replace(/(shots\/[^"\s]+?)\.png"/g, '$1.webp"'))
  for (const files of Object.values(shotsOf(path.join(dir, 'shots')))) for (const f of files) picture(f, `${place}/${path.relative(dir, f).replace(/png$/, 'webp')}`, 0)
}

const shots = { iphone: shotsOf(pictures), old: shotsOf(old) }
const of = (app, name) => shots.iphone[`${name}.png`]?.findLast((f) => f.includes(`/${app}/`))
const SCENES = [['Tab bar', 'ui.tabs.top'], ['Alert', 'ui.alert.open'], ['Sheet', 'ui.sheet.medium'], ['Grouped list', 'ui.list.show'], ['Map', 'ui.map.show'], ['Date pickers', 'ui.date.show'], ['Buttons', 'ui.buttons.show'], ['Popover', 'ui.popover.open'], ['Glass that changes shape', 'glass.morph.wide']]
const scenes = SCENES.map(([label, name], i) => `<div class="scene" id="s${i}"${i ? ' hidden' : ''}>${Object.keys(NAMES).map((a) => { const f = of(a, name); return `<figure><img ${i ? 'loading="lazy" ' : ''}src="${f ? picture(f, `media/${name}-${a}.webp`, 402) : ''}" width="402" height="874" alt="${label} in ${NAMES[a]}"><figcaption>${NAMES[a]}</figcaption></figure>` }).join('')}</div>`).join('\n')
const crop = [18 / 402, 250 / 874, 384 / 402, 655 / 874]
const glass = [
  [shots.old['glass.mount-faded.after.png']?.[0], 'old', 'expo-glass-effect 57.0.1', 'Gone, and it never comes back', 'bad'],
  [of('expo', 'glass.mount-faded.after'), 'new', 'expo-glass-effect 58.0.6', 'There', 'good'],
  [shots.old['glass.mount-faded.after@swiftui.png']?.[0], 'swiftui', 'Glass from @expo/ui 58.2.1', 'There, in the same run as the first', 'good'],
].map(([f, n, title, text, mood]) => `<figure><img src="${picture(f, `media/glass-${n}.webp`, 560, crop)}" width="366" height="405" alt="${title}: ${text}"><figcaption><b>${title}</b><span class="${mood}">${text}</span></figcaption></figure>`).join('')

const fill = { scenes, glass, picks: SCENES.map(([label], i) => `<button aria-pressed="${!i}" data-s="s${i}">${label}</button>`).join(''), iphone: table('iphone', ['swift', 'expo', 'blood']), browser: table('browser', ['flutter', 'expo', 'blood']),
  bars: [
    bars('iphone', '1,000 moving views', 'motion.views', 'fps@1000', ['swift', 'expo', 'blood'], 'Frames a second. More is better.'),
    bars('iphone', 'Finding prime numbers', 'work.primes', 'ms', ['swift', 'expo', 'blood'], 'Less is better.'),
    bars('iphone', 'Getting 5 MB from a server', 'net.big', 'text_ms', ['swift', 'expo', 'blood'], 'Less is better.'),
    bars('iphone', 'App size', 'life.size', 'mb', ['swift', 'expo', 'blood'], 'With every package the tests need. Less is better.'),
  ].join('') }
const value = (key) => { const [place, test, number, app, variant] = key.split(' '); const v = show(find(place, test, number, app, variant)); if (!v) throw new Error(`No number for ${key}`); return v }
const html = fs.readFileSync(path.join(here, 'page.html'), 'utf8').replace(/\{\{([^}]+)\}\}/g, (_, k) => fill[k] ?? value(k))
fs.writeFileSync(path.join(out, 'index.html'), html)

fs.writeFileSync(path.join(out, 'jobs.json'), JSON.stringify(jobs))
execFileSync('python3', ['-I', '-c', `
import json, os, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
def one(job):
    src, to, width, box = job
    im = Image.open(src).convert('RGB')
    if box: im = im.crop(tuple(round(v * s) for v, s in zip(box, im.size * 2)))
    if width and im.width > width: im = im.resize((width, round(im.height * width / im.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(to), exist_ok=True); im.save(to, quality=72, method=4)
with ThreadPoolExecutor() as pool: list(pool.map(one, json.load(open(sys.argv[1]))))
`, path.join(out, 'jobs.json')], { stdio: 'inherit' })
fs.rmSync(path.join(out, 'jobs.json'))
console.log(`Wrote ${out}, ${jobs.length} pictures`)
