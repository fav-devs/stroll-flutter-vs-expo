# What we met in Blood and Blood Native

Blood 0.0.23, blood-native 0.2.1, Expo 58.1.5, React Native 0.88.2. Built on Linux; seen running on 2026-12-26 in an iOS 26.5 simulator on a very busy virtual Mac. **No real iPhone has run it yet**, so the numbers below only say something beside those of the other apps from the same machine. Lines marked *source* were read in the code of the package, not seen running. Changes made after that run are marked *not yet seen*.

## In the simulator

- The app compiled the first time, and all 105 automatic tests ran to the end without a crash
- **Liquid glass stayed glass** in the pictures of every glass test: moved, grown, faded out and in, taken away and put back, in a sheet, under a pushed screen. Both ways, `GlassView` from expo-glass-effect and SwiftUI's `glassEffect`
- Real views, one per square, moved by Blood: about 60 frames a second at 100 and 400, 58 at 1000, 39 at 2500. Swift kept 60 at 2500

## Costs that matter

| What | Seen in the simulator | Where it comes from |
| --- | --- | --- |
| **Big texts are slow to hand to Blood, and everything stops meanwhile.** | A 5 MB answer: 693 ms until Blood had the text, 14 ms in Swift. Reading a 10 MB file: 1746 ms, 2 ms in Swift. A 667 ms freeze in net.smooth, seen on both threads | Blood Native, `src/wire.ts` (*source*). `Writer.str` calls `encodeUtf8`, which pushes every byte by itself into an ordinary JavaScript array; then `Writer.word` packs them four at a time. It runs in Hermes, on the thread that also runs Blood. In a trial of the same loops in the Hermes command line, `encodeUtf8` was about 70% of it. It is not base64, and JSON quoting is a small part. The app itself was not profiled |
| The same on the way out | Writing 10 MB: about 480 ms, 6 ms in Swift. Sending 5 MB: about 215 ms, 25 ms in Swift | `decodeUtf8` in the same file looks at every byte first, then decodes (*source*) |
| Parsing is not the problem | About 15 ms for the 5 MB in Blood's `std.json`, about 150 ms for `JSONDecoder` in Swift | |
| **No canvas.** One big react-native-svg drawing is far slower than real views | 1000 squares: 16 frames in the test. 2500: none | Every new path text is parsed again on the main thread and the whole layer drawn again with CoreGraphics (*source*: `RNSVGPath.updateProps`, `drawRect`) |
| 200 numbers that change every frame | 19 frames a second on the main thread, longest 101 ms. Blood's thread kept 60. 200 `UILabel`s in Swift: 59, longest 36 ms | React Native draws each changed text again in `RCTParagraphComponentView` (*source*). Only the text changes; nothing cheaper was found |

There is no way in 0.2.1 to hand over bytes. `v.fetch` and every service give a text. Handing a long answer over in pieces of 64 KB, one a frame, needs about 15 lines of JavaScript and spreads the cost out instead of removing it: `net.smooth@pieces`, *not yet seen* on iOS.

**Skia by name does not work as a canvas.** `@shopify/react-native-skia` 2.14.0 has a view, `SkiaPictureView`, but its picture is not a prop: it is made in JavaScript and set with `SkiaViewApi.setJsiProperty` (*source*). Blood can only draw the empty view. It would take a drawing layer in JavaScript, and Skia also wants Reanimated and Worklets installed. Not tried.

## Bugs and traps

| What | How to see it |
| --- | --- |
| **Blood does not know when a drawing is on the screen.** It goes on while the main thread stands still, and there is no event for "this is mounted". In the first run several pictures showed the page before. This lab now asks a small Swift module, which waits for the drawing's marker and for regular frames | `modules/lab-frames/ios/Stage.swift` |
| **A SwiftUI container by name shows nothing if its children are not in the slot it looks for**, and nothing warns. `SectionView` wants its rows in a `SlotView` named `content`: React's `<Section>` adds it, a name does not | `ui.list` in the first run: titles, no rows |
| **A web view by name never loads** until `onShouldStartLoadWithRequest` is answered, also for a page given as text. The `<WebView>` of React answers it for you | `gpu.shader` in the first run: nothing for 15 s |
| React Native drops a gradient's color stop that has no `position`, without a word. In React it is filled in for you; through `v.set_json` write `"position":null` | `gpu.gradient` in the first run: empty |
| `std.perf.now_ns()` is always 0 in the browser build. A loop that waits for time to pass never ends and freezes the page | `while std.perf.now_ns() < 1 {}` in `on`, then `npx blood-native web` |
| `npx blood-native test` passes when a function the tests don't reach does not compile. Only `blood check` finds it | Return a `str` from an unused `-> u64` function, run both |
| A `v.call` in a drawing starts before the `cmds.call`s of the message that led to that drawing. Save a value and draw a `storage.get` of it: you get the old one | `cmds.save("a", "2")` and in the next drawing `v.call(.., "storage", "get", "[\"a\"]")` |
| Two `cmds.call`s cannot time work done with `cmds.send` between them: the sent message runs first, then both calls go out together | `cmds.call` a clock, `cmds.send`, and `cmds.call` the clock from that message |
| `cmds.save` tells you nothing: no answer, no error. The file is written 100 ms after the last change (*source*) | `src/services.ts`, `storage` |
| Two files of one namespace can't both have a `priv struct` with the same name | `priv struct Taken {}` in two files: `duplicate_definition` |
| In the browser, `cmds.animate` moves the text of a card apart from its card | Test page "Layout animation", picture `middle` |

## Not there in 0.2.1

What the lab did instead is in brackets.

- **Glass, blur, masks, shaders, canvas.** Nothing of its own. [Glass and blur by name from Expo packages, WebGL in a web view for the shader. Star-shaped masks: not possible]
- **Shared transitions.** [One view drawn between two places by a spring in Blood]
- **The system's zoom transition.** Not in react-native-screens 4.31.0 or @expo/ui 58.2.1 either (*source*)
- **Work in the background.** Blood runs and draws on one thread, and nothing may outlive a message. Parsing a big answer or sorting stops every animation Blood draws
- **Animations that are safe from your code.** Springs are worked out on the same thread. Only what the system moves itself goes on: screens, tabs, scrolling, `cmds.animate`
- **3D turns, gradients of three colors, blend modes** in `Style`. [All three work through the prop's name: `v.name` and `v.set_json`]
- **Wide color.** `Color` is 32-bit sRGB. [A prop with a color space, on iOS only]
- **An event for a loaded picture** on `v.image`. [`ExpoImage` by name]
- **Files, a database, secure storage, WebSocket, streamed answers, reading the clipboard, setting dark mode, spoken messages for VoiceOver.** [Small services in `index.js`, or Expo modules called by name]
- **A timeout for `v.fetch`.** [`v.after`, then stop drawing the request, which cancels it]
- **An answer from a view's function.** `cmds.view_call` gives none (*source*). [The camera's `onPictureSaved` event]
- **Scrolling by code with your own timing.** `cmds.scroll_to` only has the system's. [The `contentOffset` prop every frame]
- **More than one button on a side of the navigation bar, or an SF Symbol there.** `Screen` takes one word a side
- **Sheet stops of your choice.** `Screen` has half and full (*source*: `[0.5,1]`), and code can't move between them. [SwiftUI's sheet by name]
- **Test ids.** `v.test_id` is in the repository, not in 0.2.1

## The browser build is a preview

- Native views by name are labelled boxes, so controls, glass, map, web view, video and camera can't be tried there
- `index.js` can't import packages there: no SQLite, no secure storage
- The refresh control is left out, a scroll view ignores `contentOffset`, and every color becomes `rgba()` (*source*: `web/runtime.js`)
- The page is a drawn phone. `tool/web.mjs` changes its CSS to fill the window

## Surprises

- One message means a drawing to find who sent it, your `on`, and another drawing (*source*). 500 open `v.call`s are all drawn again for each of the 500 answers
- `v.time()` is in whole milliseconds
- Props of a named view are JSON text that Blood reads again in every drawing
- A closure that captures something can't be kept in a variable, only passed on
- `let n = 0` followed by `n += 1` is sometimes refused until you write the type
- `$` starts a value inside a text, so SwiftUI's `"$type"` needs `$$type` or a raw string

## What was good

- Any Expo or Fabric view and module can be used from Blood by its name, without a wrapper: about 30 SwiftUI views here
- Motion as a plain function of time: a spring can be stopped at a moment for a picture and be the same each time
- Tests in Blood play whole pages of an iPhone on Linux, in seconds: taps, drags, events of native views, answers of modules, time. All 118 pages are opened that way. What the phone itself does they can't know: the four faults above passed them all
- The tests refuse two views with the same key, and props that aren't JSON
- A request, timer or listener lives as long as you draw it. Cancelling is not drawing it, and the server saw the cancelled request
- Error messages of the compiler say what to write instead
- `std.json` reads into structs and gives an ordinary error for cut-off JSON
- The whole app compiles in seconds
