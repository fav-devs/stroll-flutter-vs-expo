# The lab

The same 122 tests in Flutter, Expo, Blood and plain Swift, to see what each can really do on a phone. [catalogue.mjs](catalogue.mjs) is the list. This page is what every app must keep to, so that the numbers can be compared.

| Folder | What |
| --- | --- |
| `lab/flutter`, `lab/expo`, `lab/blood` | The three apps |
| `lab/swift` | The control: the same screens with Apple's own tools. If something breaks here too, it is Apple's |
| `lab/collector` | A small server on your computer. Serves the test files, tells apps what to run, takes pictures of the simulator, keeps the results |
| `lab/engine` | Reads the results and works out the statistics and the report |
| `lab/ci` | Runs all of it on a Mac at GitHub |

## Honesty

1. **Never make a number or a claim up.** A test that did not run has no result. A test that can't be done is `unsupported` with the reason.
2. **Say how it was done.** `how` is `system` (the real UIKit, SwiftUI or browser control), `library` (someone's package), `drawn` (the framework's own imitation) or `none`.
3. **Use what a good developer in that framework would use.** The usual, maintained way, tuned with normal care. Don't cripple one and don't write heroic native code for another. A small native bridge is allowed only where the framework's users normally would; then say so in `notes`.
4. **Same work.** Same sizes, counts, durations and checks as in the catalogue. Check answers (primes, bytes, rows) and fail if they are wrong.
5. **A failure is a result.** Catch errors per test, save the message, go on with the next one.

## The app

Home: a list of the groups, each opening its tests, each test opening its own full page. Top of the home page: **Run all**, **Run a group**, **Share data**, the collector's address (editable, remembered), and how many results are saved. A badge per test: passed, failed, looked at, not possible, not run. A test page has a plain header with a back button, then the test, then its numbers. Anything `hand` works when a person opens it and is skipped in an automatic run. Light and dark both work. Plain look: system font, system background, one accent color `#5B3DF5`. No text smaller than 12.

App id `com.example.lab.<flutter|expo|blood|swift>`, name `Lab Flutter` and so on, iOS 17 or later (glass only from 26, otherwise `unsupported`), plain HTTP allowed (this is a test tool). Permission texts for camera, photos, location, Face ID and local network are filled in.

## Talking to the collector

Address: what the person typed, else on the web `?server=` or nothing, else `http://127.0.0.1:8790`. If it doesn't answer within 1.5 s the app works on its own, and tests that need it are `skip` with the reason `no collector`.

| Call | When |
| --- | --- |
| `POST /hello` `{app, run}` | At the first drawn frame, before anything else |
| `GET /plan?app=<app>` | After that. `{auto, only:[ids or groups], skip:[ids], relaunch}`. With `auto` the app runs those tests by itself, in the order of the catalogue |
| `POST /shot` `{app, run, test, phase, rect, dpr}` | At each phase in `shots`, when the screen shows it and is at rest or at that moment of the motion. **Wait for the answer** (at most 5 s) before going on. `rect` is `[x,y,w,h]` in points of the interesting area. If a picture is of a motion, hold the motion at that moment while waiting |
| `POST /mark` `{app, run, test, what:"start"\|"end"}` | Around each test, so the runner can measure processor time and memory from outside. Don't wait longer than 300 ms |
| `POST /results` | After every test the whole run so far, and once more with `done:true` at the end |
| `POST /log` `{app, text}` | Anything worth knowing |

Test files: `/img/...`, `/page`, `/net/...` as named in the catalogue, and:

- Formats: `/img/sample.jpg .png .webp .avif .heic .gif .svg` (600 × 400, the format's name is written on it). Thumbs: `/img/thumb/0.jpg` to `99.jpg`, 300 px. `rings.png` 1600², `p3.png` 800 × 400, `ramp.png` 1200 × 300.
- `ramp.png` goes left to right from `#0B1026` to `#5B3DF5` in plain sRGB. Use those two colors for your own gradient in `image.bands`.
- `/net/json?n=N` gives `{n, items:[{id:int, name, email, active:bool, score:number (sometimes whole), age:int, created: ISO date, tags:[3 strings], place:{city,lat,lng}, note:null}]}`.
- `/net/aborted` gives `{count}`, a running total: read it before and after. `/net/upload` gives `{bytes, sha256}`. `/net/stream` is 20 JSON lines of about 1 KB, `{part, of, pad}`. `/net/ws` echoes text and binary. `/net/broken` is status 200 with cut-off JSON.
- `relaunch` in the plan is true only when the runner opens the app a second time for `store.keep`. Then run just what is in `only`.
- `/shot` answers `{ok:true}` or `{ok:false, reason}`. Go on either way.
- With no address known on the web, use the page's own origin when it is served under `/app/<name>/`.

## Saving

The app keeps every run itself, also with no collector: `Documents/lab/<run>.json` on a phone (visible in the Files app: `UIFileSharingEnabled`, `LSSupportsOpeningDocumentsInPlace`), `localStorage["lab:<app>"]` (a JSON list of the last 5 runs) in a browser. Written after every test, so a crash loses one test. On a phone, **Share data** opens the share sheet with that file. In a browser it downloads it.

```json
{
  "schema": 1,
  "app": "flutter", "run": "flutter-20261226-101500-a1b2",
  "framework": "Flutter 3.50.4", "mode": "release",
  "platform": "ios", "os": "26.4", "device": "iPhone 18 Pro", "simulator": true,
  "screen": { "width": 402, "height": 874, "dpr": 3, "hz": 120 },
  "started": "2026-12-26T10:15:00Z", "done": false,
  "tests": [
    {
      "id": "motion.views", "status": "pass", "how": "drawn", "ms": 9120,
      "reason": "", "notes": "Transform.translate on RepaintBoundary",
      "metrics": { },
      "samples": { "each_ms": [1.2, 1.3] },
      "frames": { "100": [16.6, 16.7], "400": [16.7, 33.2] },
      "frame_source": "ui"
    }
  ]
}
```

- `status`: `pass`, `fail` (it should work and doesn't), `unsupported` (this framework can't), `skip` (not here: no camera, no collector), `look` (a picture has to decide).
- A second way to do the same test may be saved as an extra entry, `<id>@<variant>`, such as `glass.fade-out@swiftui`. Its pictures use the plain id and put the variant on the phase: `after@swiftui`. Variants are shown, never ranked.
- `mode`: `release`, `profile` or `debug`, the truth.
- Save **raw samples, not averages**. For a metric measured in rounds put every round into `samples` under the metric's name and leave it out of `metrics`. `metrics` is for single values.
- `frames`: milliseconds between drawn frames, for the whole measured time, without the first 300 ms. Without steps use the key `all`. `frame_source` says where they come from: `ui` (the thread that draws), `js` (the code thread), `raf` (browser). If you have both, put the other one in `frames_js`.
- `animated_by`: `code` when the framework's own code thread works out the motion on every frame (then `frames_js` matters as much as `frames`, and the engine uses the worse one), `system` when the system or the drawing thread does it alone.
- `device` is the hardware id, such as `iPhone18,1`, also in a simulator if it can be read.
- Clocks are monotonic with at least 0.1 ms resolution where there is one.
- On the web `platform` is `web` and `os` is the browser's name and version.

## The glass stage

So that pictures can be compared by a program, all `glass.*` tests use one stage: 360 × 420 points, centred, `rect` in `/shot` is the stage.

- Backdrop: vertical stripes 24 points wide, repeating `#FF5A2A #1B8CF8 #C2EF45 #111114 #FFFFFF #A3123A`, with a white line 3 points high every 60 points. The first stripe starts at x = 0, the first line at y = 30.
- The glass: 240 × 120, corner radius 32, centred in the stage. No text or shadow on it in the comparison tests. Regular style unless the test says otherwise.
- After every motion the glass is back in exactly this place for the `after` picture. The engine compares `before` and `after`, and both with `none`: if `after` looks like `none`, the glass is gone.

## The generator

Numbers for `work.sort`, words for `work.text` and random-looking positions come from this, so all apps get the same ones:

```
seed = 1; next(): seed = (seed * 48271) mod 2147483647; return seed
```

Words are `"w" + (next() mod 5000)`; 5000 or slightly fewer are distinct, and the app saves the count in `notes`.
