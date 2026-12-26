# Stroll, built three times

The same playful app in Flutter, in Expo (React Native) and in [Blood](https://github.com/erkamyaman/blood-native), sharing one set of hand-drawn vector art.

[![Flutter, Expo and Blood, left to right, doing the same tour](docs/media/tour.gif)](docs/media/side-by-side.mp4)

Full videos: [side by side](docs/media/side-by-side.mp4), [Flutter](docs/media/flutter.mp4), [Expo](docs/media/expo.mp4), [Blood](docs/media/blood.mp4). They were recorded one frame at a time, so they show the motion and not how fast any of the apps runs.

| Folder | What it is |
| --- | --- |
| `docs/` | The built website: all three apps live, side by side. Ready to host as it is. |
| `stroll-flutter/` | Flutter 3.50 app. Motion and state live in `lib/world.dart`. |
| `stroll-expo/` | Expo SDK 58 app. Motion and state live in `src/world.ts`. |
| `stroll-blood/` | Blood Native 0.2.1 app. Motion is in `src/motion.blood`, state and poses in `src/world.blood`. |
| `art/` | The drawings. `node art/build.mjs` rewrites them for all three apps. |
| `demo/` | The page around the apps, the script that builds `docs/`, and the video recorder. |
| `lab/` | The native test lab: 122 tests in Flutter, Expo, Blood and plain Swift, and the engine that does the statistics. |

## How they compare

| | Flutter | Expo | Blood |
| --- | --- | --- | --- |
| Web download, gzipped, without fonts | 2.65 MB | 0.45 MB | 0.39 MB |
| App code, without art and tests | 102k characters | 96k characters | 101k characters |
| Frames a second in Chrome, no graphics card | 8 to 25 | 60 | 60 |
| Main-thread work per frame, changing the leaderboard period | not comparable without a graphics card | 6 ms | 2.3 ms |
| Turning a badge round | real 3D | real 3D | drawn narrower |
| Web build after a one-line change | 15.8 s | 5.2 s | 1.3 s |
| Tests | one walk through every screen | none | eleven, about 2 seconds |

**What was better in Blood**

- Tests run the real app without a browser or simulator: they tap, drag, throw and wait, in about 2 seconds.
- Starting a drag cancels the button under the finger by itself. Expo needed a hand-written guard, and Flutter needed one shared parent for its drags.
- The screen is a function of state and time, so there are no animations to connect. Expo's silent "never updates" trap can't happen.
- That led to springs written as formulas of time, so delays, throws and mid-flight changes are exact.
- It was the smallest download and did less work per frame than Expo in the leaderboard and the shop. The badge sheet was about equal, and at rest Blood did slightly more.
- A web build after a one-line change took 1.3 seconds, against 5.2 for Expo and 15.8 for Flutter.

**What was worse in Blood**

- No 3D rotation, uneven scaling, transform origin, SVG clipping, dashes or SVG text. Badge turns, the squash and the stitches are all worked around.
- Drags report how far the finger moved, not where it is, so the honeycomb swelling starts from the badge you touched first and can be slightly off.
- A gradient's first colour is also painted behind it, so one that fades to clear leaves a hard edge. Starting from the clear end avoids it.
- The browser build ignores `pointerEvents` and test ids, and has no blur. `stroll-blood/tool/web.mjs` adds page rules for the first and last.
- There is no way to ask for continuous drawing. A spring that never arrives keeps the faces blinking, and the whole screen is worked out again every frame.
- `blood-native test` passes even if code it never reaches doesn't compile. Run `blood check` too.
- It is an early alpha with few examples, so some answers came from reading its source.

Blood was built last, from two finished versions, so this says nothing about which is quickest to build in.

## The native test lab

Can these really feel native? `lab/` runs the same 122 tests in all three, with a plain Swift app as the yardstick: liquid glass, iOS controls, shared transitions, animation, camera, network, storage and system features. Each app saves its own numbers and pictures, and one command turns them into a report.

- **Results:** open `docs/lab/`, or `/lab/` on the live site.
- **Run it on your iPhone:** [lab/README.md](lab/README.md) has the steps. You need a Mac with Xcode.
- **What Blood was like to build with:** [lab/blood/FINDINGS.md](lab/blood/FINDINGS.md)

The iPhone results come from a simulator on GitHub's Macs. Pushing to the branch `lab-run` starts a run, and `lab/ci/run.json` says which apps and how many rounds. The results land on the branch `lab-results`.

## Put it online

`docs/` is plain files, so no build step is needed.

- **Cloudflare:** connect this repo and leave the build command empty. `wrangler.jsonc` already points at `docs/`. If you set it up as a Pages project instead, enter `docs` as the output directory.
- **GitHub Pages:** Settings > Pages > Deploy from a branch, then choose `main` and `/docs`.

To see it on your own computer:

```bash
npx serve docs
```

After changing any of the apps, rebuild and commit `docs/`:

```bash
bash demo/build.sh
```

## Run

Flutter (add `-d chrome` for web):

```bash
cd stroll-flutter && flutter pub get && flutter run
```

Expo (press `w` for web, or `i` / `a` for a simulator):

```bash
cd stroll-expo && npm install && npx expo start
```

Blood ([install the compiler](https://github.com/erkamyaman/blood-native#readme) first). The first command builds it for the browser, and the second runs the checks:

```bash
cd stroll-blood && npm install && npm run build:web && npx serve dist
```

```bash
cd stroll-blood && blood check && npm test
```

Tested in Chrome, and opened in an iPhone simulator (iOS 26.5). None of them has run on a real phone or on Android yet.

## Credits

Recreated as an experiment from a designer's "Leaderboards and badges" screen recording. All artwork here is redrawn. `docs/blood` includes the browser runtime from Blood Native (MIT, Erkam Yaman). Fonts are Inter and Nunito, both under the SIL Open Font License.
