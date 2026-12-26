// What Blood has to ask JavaScript for: things of the phone or browser that Blood Native
// 0.2.1 has no way to. No test logic here.
import { services } from 'blood-native'
import 'blood-native/entry'

const browser = typeof document !== 'undefined'
const native = (name) => require('expo').requireOptionalNativeModule(name)
const frame = () => new Promise((done) => requestAnimationFrame(done))
const beats = browser ? null : native('LabFrames')

// ───────── what this device is

function browserName() {
  const agent = navigator.userAgent
  const known = [['Edg', 'Edge'], ['Firefox', 'Firefox'], ['Chrome', 'Chrome'], ['Version', 'Safari']]
  for (const [key, name] of known) {
    const found = agent.match(new RegExp(`${key}/([\\d.]+)`))
    if (found) return `${name} ${found[1]}`
  }
  return 'browser'
}

function firstServer() {
  const given = new URLSearchParams(location.search).get('server')
  if (given) return given.replace(/\/+$/, '')
  return /^\/app\/[^/]+\//.test(location.pathname) ? location.origin : ''
}

const laps = { at: {}, all: {} }

services.add('lab', {
  async boot() {
    const id = Math.random().toString(16).slice(2, 6).padEnd(4, '0')
    if (browser) {
      return { id, server: firstServer(), os: browserName(), device: navigator.platform || 'browser', simulator: false, hz: 0, low_power: -1, glass: false, mode: 'release', engine: 'wasm', beats: false, runs: kept().length }
    }
    const { Platform } = require('react-native')
    const device = require('expo-device')
    const facts = beats ? await beats.facts() : { hz: 0, low_power: false }
    const engine = require('./package.json')['blood-native'].engine
    return {
      id, server: '', os: String(Platform.Version), device: facts.model || device.modelId || 'iPhone', simulator: !device.isDevice,
      hz: facts.hz, low_power: facts.low_power ? 1 : 0, glass: !!native('ExpoGlassEffect')?.isLiquidGlassAvailable,
      mode: __DEV__ ? 'debug' : 'release', engine: __DEV__ ? 'javascript' : engine, beats: !!beats, runs: runs().length,
    }
  },
  // the cheapest call there is: a native function that gives back 1
  ping: () => (beats ? beats.ping() : 1),
  // Blood's own clock, std.perf.now_ns, always says 0 in a browser: laps are timed here instead
  lap(name, end) {
    if (!end) laps.at[name] = performance.now()
    else (laps.all[name] ??= []).push(performance.now() - laps.at[name])
  },
  job(name) {
    laps.at[name] = performance.now()
  },
  laps() {
    const all = Object.entries(laps.all).map(([name, values]) => ({ name, values }))
    laps.all = {}
    return all
  },
  burn(ms) {
    const until = performance.now() + ms
    while (performance.now() < until);
  },
  // after the next frame has been handed to the screen
  async painted() {
    await frame()
    await frame()
  },
  theme(name) {
    if (browser) globalThis.bloodNative.theme(name === 'auto' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : name)
    else require('react-native').Appearance.setColorScheme(name === 'auto' ? 'unspecified' : name)
  },
  // SwiftUI wants the number of a state object for its search field
  words: () => {
    const State = native('ExpoUI')?.ObservableState
    globalThis.labWords ??= State && new State({ value: '' })
    return globalThis.labWords?.__expo_shared_object_id__ ?? 0
  },
  navigate({ url, lockIdentifier }) {
    require('react-native').TurboModuleRegistry.get('RNCWebViewModule')?.shouldStartLoadWithLockIdentifier(!!url, lockIdentifier)
  },
})

// ───────── frame times

let running = 0
let seen = []

services.add('frames', {
  start() {
    const mine = ++running
    seen = []
    const from = performance.now()
    const next = () => {
      if (mine !== running) return
      seen.push(performance.now() - from)
      requestAnimationFrame(next)
    }
    requestAnimationFrame(next)
    return beats?.start()
  },
  async stop() {
    running++
    const ui = beats ? await beats.stop() : { ticks: [], fresh: [], blanks: 0 }
    return { js: seen, ui: ui.ticks, fresh: ui.fresh, blanks: ui.blanks }
  },
  // what the main thread knows of the screen
  settled: (page, ms) => beats.settled(page, ms),
  seen: (what, ms) => beats.seen(what, ms),
})

// ───────── files

const KEY = 'lab:blood'
const kept = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY)) ?? []
  } catch {
    return []
  }
}
const files = () => require('expo-file-system')
const folder = () => {
  const { Directory, Paths } = files()
  const lab = new Directory(Paths.document, 'lab')
  if (!lab.exists) lab.create({ intermediates: true })
  return lab
}
const runs = () => folder().list().filter((file) => file.name.startsWith('blood-') && file.name.endsWith('.json'))
const kind = 'application/json'

services.add('disk', {
  save(run, text) {
    if (!browser) {
      const { File } = files()
      new File(folder(), `${run}.json`).writeSync(text)
      return runs().length
    }
    const all = kept().filter((each) => each.run !== run)
    all.push(JSON.parse(text))
    let last = all.slice(-5)
    for (;;) {
      try {
        localStorage.setItem(KEY, JSON.stringify(last))
        return last.length
      } catch (error) {
        if (last.length < 2) throw error
        last = last.slice(1)
      }
    }
  },
  async share(run) {
    if (!browser) {
      const { File } = files()
      const file = new File(folder(), `${run}.json`)
      const all = runs()
      await require('expo-sharing').shareAsync((file.exists ? file : all[all.length - 1]).uri, { mimeType: kind, UTI: 'public.json' })
      return
    }
    const all = kept()
    const data = all.find((each) => each.run === run) ?? all[all.length - 1]
    if (!data) throw new Error('nothing saved yet')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: kind }))
    link.download = `${data.run}.json`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  },
  // the 10 MB test file
  async write(name, text) {
    if (!browser) {
      const { File, Paths } = files()
      await new File(Paths.cache, name).write(text)
      return
    }
    const file = await (await navigator.storage.getDirectory()).getFileHandle(name, { create: true })
    const out = await file.createWritable()
    await out.write(text)
    await out.close()
  },
  async read(name) {
    if (!browser) {
      const { File, Paths } = files()
      return new File(Paths.cache, name).text()
    }
    const file = await (await navigator.storage.getDirectory()).getFileHandle(name)
    return (await file.getFile()).text()
  },
  async remove(name) {
    if (!browser) {
      const { File, Paths } = files()
      new File(Paths.cache, name).delete()
      return
    }
    await (await navigator.storage.getDirectory()).removeEntry(name)
  },
  async size(uri) {
    const { File } = files()
    return new File(uri).size
  },
})

let base = null

services.add('sql', {
  open() {
    base = require('expo-sqlite').openDatabaseSync('lab.db')
    base.execSync('drop table if exists people; create table people (id integer primary key, name text not null, age integer not null); create index people_name on people (name);')
  },
  insert(rows) {
    const from = performance.now()
    base.withTransactionSync(() => {
      const add = base.prepareSync('insert into people (name, age) values (?, ?)')
      try {
        for (const row of rows) add.executeSync(row)
      } finally {
        add.finalizeSync()
      }
    })
    return (performance.now() - from).toFixed(1)
  },
  find(names) {
    const look = base.prepareSync('select id from people where name = ?')
    try {
      return names.map((name) => look.executeSync([name]).getFirstSync()?.id ?? -1)
    } finally {
      look.finalizeSync()
    }
  },
  sum: () => base.getFirstSync('select sum(age) as total from people').total,
  close() {
    base.closeSync()
    base = null
  },
})

// ───────── network that http.fetch can't do

let socket = null

services.add('socket', {
  addListener(_, run, url) {
    const mine = new WebSocket(url)
    socket = mine
    mine.onopen = () => run('open')
    mine.onmessage = ({ data }) => run(`echo ${data}`)
    mine.onerror = () => run('error')
    return { remove: () => mine.close() }
  },
  send: (text) => socket.send(text),
})

services.add('stream', {
  addListener(_, run, url) {
    const abort = new AbortController()
    const read = async () => {
      const get = browser ? fetch : require('expo/fetch').fetch
      const answer = await get(url, { signal: abort.signal })
      const body = answer.body.getReader()
      const words = new TextDecoder()
      for (;;) {
        const { done, value } = await body.read()
        if (done) break
        run(`part ${words.decode(value, { stream: true })}`)
      }
      run('end')
    }
    read().catch((error) => run(`error ${error.message}`))
    return { remove: () => abort.abort() }
  },
})

// a long answer in pieces, one a frame: a piece costs little to hand to Blood, the whole stops everything
services.add('pieces', {
  addListener(_, run, url, size) {
    const abort = new AbortController()
    const read = async () => {
      const whole = await (await fetch(url, { signal: abort.signal })).text()
      for (let at = 0; at < whole.length && !abort.signal.aborted; at += size) {
        run(`part ${whole.slice(at, at + size)}`)
        await frame()
      }
      run('end')
    }
    read().catch((error) => run(`error ${error.message}`))
    return { remove: () => abort.abort() }
  },
})

// ───────── the system

services.add('system', {
  paste: () => (browser ? navigator.clipboard.readText() : require('expo-clipboard').getStringAsync()),
  async copy(text) {
    if (browser) await navigator.clipboard.writeText(text)
    else await require('expo-clipboard').setStringAsync(text)
  },
  async notify(title, seconds) {
    const notes = require('expo-notifications')
    notes.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) })
    const { granted } = await notes.requestPermissionsAsync()
    if (!granted) throw new Error('not allowed')
    return notes.scheduleNotificationAsync({ content: { title }, trigger: { type: notes.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds } })
  },
  say(text) {
    if (!browser) require('react-native').AccessibilityInfo.announceForAccessibility(text)
  },
  addListener(_, run) {
    if (browser) return { remove() {} }
    return require('react-native').AppState.addEventListener('memoryWarning', () => run('memory'))
  },
})

// ───────── the browser preview has no picture events and no way to scroll by code

if (browser) {
  services.add('page', {
    async pictures() {
      const all = [...document.querySelectorAll('#app img')]
      const drawn = await Promise.all(all.map((image) => image.decode().then(() => image.naturalWidth > 0, () => false)))
      await frame()
      await frame()
      return drawn
    },
    scroll(far, ms) {
      const list = document.querySelector('#app .bn-scroll')
      const from = performance.now()
      const next = () => {
        if (!list?.isConnected) return
        const part = Math.min(1, (performance.now() - from) / ms)
        list.scrollTop = far * part
        if (part < 1) requestAnimationFrame(next)
      }
      next()
    },
    // share of the list's own rows that are missing where the list is looked at
    addListener(_, run) {
      let total = 0
      let blank = 0
      const timer = setInterval(() => {
        const list = document.querySelector('#app .bn-scroll')
        if (!list) return
        const box = list.getBoundingClientRect()
        const missing = [0.1, 0.5, 0.9].some((part) => {
          const at = document.elementFromPoint(box.x + box.width / 2, box.y + box.height * part)
          return at === list || at === list.firstElementChild
        })
        total++
        if (missing) blank++
        run([blank, total])
      }, 100)
      return { remove: () => clearInterval(timer) }
    },
  })
}
