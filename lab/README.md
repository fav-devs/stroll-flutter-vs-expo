# The lab

The same 122 tests in Flutter, Expo, Blood and plain Swift. The list is [catalogue.mjs](catalogue.mjs), the rules for the apps are in [SPEC.md](SPEC.md).

You need Node 22 or newer. Run every command from the top folder of this repository.

## On your own iPhone

1. Connect the phone to the Mac and install one lab app on it. Each app's own folder says how. Build in **release** mode: debug builds are slow and are never compared with release builds.
2. Start the collector on the Mac. It prints an address such as `http://192.168.1.20:8790`.

   ```bash
   node lab/collector/server.mjs --auto --resume
   ```

3. Put the phone on the same Wi-Fi, turn off Low Power Mode, and close other apps.
4. Open the lab app, type in the address and allow the local network when iOS asks. Close the app and open it again: the tests start on their own. **Run all** starts them by hand.
5. Do the same with the other apps, one after the other, never two at once. Run each app **five times** if you can. Numbers that are taken once per run need five runs before the report calls a difference.
6. Make the report and open it.

   ```bash
   node lab/engine/run.mjs lab/results --out lab/results/report
   ```

   ```bash
   open lab/results/report/index.html
   ```

No computer at hand? The app works alone and keeps its results. **Share data** gives you a file to drop onto the report page. Tests that need the collector are then marked as not run.

The collector can't photograph a real phone, so look at the `glass` tests yourself there. Tests marked `hand` need your finger and are never run on their own.

The collector is for a home network only. Anyone on the same network can reach it while it runs.

## In the iOS simulator

Here the collector takes the pictures too. `Runner` stands for the name of the app's program, for its processor time and memory.

```bash
node lab/collector/server.mjs --auto --resume --shots simctl --phone booted --pid-of Runner
```

## The web versions

Needs `playwright` with Chromium. Give it one or more finished web builds. It runs them one after the other, five cold starts first, then all tests, then a second start for `store.keep`.

```bash
node lab/collector/web.cjs flutter=lab/flutter/build/web expo=lab/expo/dist-web
```

Only a few tests or groups:

```bash
node lab/collector/web.cjs expo=lab/expo/dist-web --only net,work.sort
```

It ends with an error if an app did not finish or a test has no result, and says which. If an app hangs for two minutes, it is opened again and goes on after that test. This Chromium draws without a graphics chip, so its animation numbers say nothing about a phone.

To serve web builds to a browser of your own:

```bash
node lab/collector/server.mjs --static flutter=lab/flutter/build/web expo=lab/expo/dist-web
```

Then open `http://127.0.0.1:8790/app/flutter/`.

## The report

Three files come with the page: `summary.json`, `summary.csv` and `runs.json` (every raw number). The page needs no server and no internet. You can drop result files on it, and it shows what the web apps of the same site have saved in this browser. For a page without results, to put beside hosted web builds:

```bash
node lab/engine/run.mjs --page some/folder/index.html
```

How to read it:

- **Each device has its own section.** A simulator, a phone and a browser are never compared with each other. Neither are two computers. The names apps give a browser or a simulator don’t matter: version, screen size and computer do.
- **The big number** is the median, or the average frame rate. Below it is the range the true value lies in with 95 % certainty.
- **✓ best** needs two things: the ranges don't overlap, and the gap is over 5 %. Otherwise it is a tie.
- **All smooth** means every app reached the refresh rate of the screen. That is good, but it says nothing about who is faster, so nobody gets a point.
- **Too few to compare** means fewer than five rounds. Run it again.
- **Too short to judge** means under one second of frames was measured. The work was over too soon.
- **Noisy** means the rounds are far apart: their range is over half of the median. Don’t rely on it. A noisy number only wins if even the ranges don’t touch.
- **Not comparable** means two different jobs: debug and release builds, a real system control and a drawn copy, or frame times from two different clocks. The reason stands beside it.
- **Slowest 1 %** is the frame rate if every frame were as slow as the slowest ones. This is what you feel as a stutter. Small errors of the clock are taken out first: a gap counts as whole screen refreshes.
- **Longest freeze** is the longest wait for a new picture. A stop of half a second disappears in an average, so it is compared on its own in the four tests about not getting stuck.
- **Under 0.6 fps** means no new picture came in the whole step. That is counted as very slow, not as missing. A step lasts 2 s, and the first 0.3 s are not saved.
- **Code thread** is the thread some frameworks work out their motion on. If a test says `animated_by: "code"`, the slower of the two threads counts, and the report says which. Otherwise the drawing thread counts and the code thread is only shown.
- **Glass kept, gone or changed** comes from comparing the pictures before and after, and one without glass. The limits are explained in [engine/glass.mjs](engine/glass.mjs). Look at the pictures too.
- **Swift** is the control. It takes no part in winning. If something breaks there as well, it is Apple's.
- **Extra, not ranked** is a second way an app did the same test, such as `swiftui` or `expo-ui`. It is only there to look at: it never counts in the scoreboard.
- **Problems in the data** at the bottom lists everything that was left out, and why.

## For scripts

These answer only on the computer the collector runs on.

| Call | What |
| --- | --- |
| `GET /status` | Which apps said hello, how many results, done or not |
| `POST /plan` `{auto, only, skip, relaunch}` | Changes what the next app start runs. `relaunch: true` for the second start of `store.keep` |
| `POST /launch` `{app}` | Send it right before you open an app. The next `/hello` then knows the start time, as `start_ms` |
| `GET /use?app=` | Processor time and memory now (needs `--pid-of`) |
| `POST /runner` `{app, test}` | Saves a number measured from outside: `life.start`, `life.memory`, `life.size` or `life.build` |
| `GET /shots/next`, `POST /shots/done?id=&cropped=` | With `--shots cmd`: your script gets each picture order and sends back a PNG. An answer within 4.5 s counts |

A `build.json` `{app, build_s, size_kb}` beside a results folder is read as build time and app size.

Results are kept as `lab/results/<app>/<run>/run.json`, with the pictures, the marks and what the collector saw beside it.

## Tests of the tools

```bash
node --test lab/collector/test/*.test.mjs lab/engine/test/*.test.mjs
```

The test pictures and the film are drawn by [collector/make/files.py](collector/make/files.py) and checked in.
