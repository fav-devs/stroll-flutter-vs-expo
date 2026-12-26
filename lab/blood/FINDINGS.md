# What we met in Blood and Blood Native

Blood 0.0.23, blood-native 0.2.1, Expo 58.1.5, React Native 0.88.2. Seen on 2026-12-26 on **one simulator** (iPhone 17 Pro, iOS 26.5, 60 Hz) on a busy virtual Mac. **No real iPhone has run it.** So the numbers only mean something beside those of the Swift app from the same machine.

*Source* means: read in the code of the package, not seen running.

## Is it good enough?

As far as one simulator can tell. How it feels under a finger, the camera, 120 Hz, heat and battery were not tested.

| Kind of app | Answer | Why |
| --- | --- | --- |
| Lists, forms, settings, tabs, ordinary screens | **Mostly yes** | The controls are the system's own. Lists scrolled at 60 frames a second without blank rows. Two things to check first: the start of a push stutters, and a bar that moves with the keyboard needs a workaround |
| Liquid glass and custom motion | **Yes** | Glass stayed glass in every picture: moved, grown, faded to nothing and back, mounted inside a fade, in a sheet of our own. Springs, card transitions and interrupted motion held 60. The glass comes from Expo packages, not from Blood Native |
| Heavy computing | **Yes, with care** | As fast as Swift or faster in our four tests. But it runs on the thread that also draws your motion, so long work stops it |
| Big answers, big files, offline data | **Not yet** | Every text is copied byte by byte in JavaScript. 5 MB stops the app's motion for more than half a second |
| Drawing, charts with thousands of parts, games | **No** | There is no canvas. About 1000 moving views are fine, 2500 are not |
| Camera and video | **Not known** | Playing a video works. The simulator has no camera |
| An app that must look like the newest iOS everywhere | **Partly** | SwiftUI views can be used by name, but you have to know their inner names. The zoom transition, symbols in the navigation bar and your own sheet stops are missing from Blood Native itself |

It is also young: version 0.2.1. Several things here fail without a message, and you find out only on a phone.

## Numbers

Five rounds, middle value. Tests that ran once are marked with ¹. *Low 1%* is the frame rate of the slowest hundredth of the frames.

| Test | Blood Native | Swift |
| --- | --- | --- |
| Glass that moves, scrolls, merges; springs; card transitions; blur; shadows; masks | 60 fps | 60 fps |
| 36 glasses over a moving page | 58 fps | 56 fps |
| 1000 moving views | 57 fps, low 1% 30 | 60 fps, low 1% 60 |
| 2500 moving views | 35 fps, low 1% 15 | 60 fps, low 1% 60 |
| 3000 particles (one SVG drawing) | 20 fps | 60 fps |
| 1000 squares as one SVG drawing | 8 fps | not done |
| 200 numbers that change every frame | 20 fps | 54 fps |
| Longest stop in a system push or pop | 98 ms | 17 ms, **but not measured the same way**, see below |
| 5 MB answer: until the text is there | 623 ms | 11 ms |
| 5 MB answer: parsing it | 15 ms | 157 ms |
| Longest stop while that happens | 600 ms | 17 ms |
| The same in pieces of 64 KB | 17 ms, one normal frame | not done |
| Sending 5 MB | 215 ms | 20 ms |
| 10 MB file: write, read | 409 ms, 1486 ms | 7 ms, 2 ms |
| 500 small values: write, read | 32 ms, 95 ms | 145 ms, 0.9 ms |
| Database: insert 5000 rows | 90 ms, of which expo-sqlite itself 43 | 7 ms |
| Database: 200 look-ups, one sum | 6.0 ms, 0.4 ms | 7.5 ms, 0.4 ms |
| 100 pictures a second time ¹ | 193 ms | 29 ms |
| Primes, sorting, matrix, text | 5.4, 12.8, 3.2, 3.6 ms | 7.2, 16.6, 5.9, 15.0 ms |
| One call from Blood to native and back | 16 µs | 0.03 µs |
| Start (very uneven) | 2.5 s | 2.0 s |
| Memory at the end ¹ | 730 MB | 435 MB |
| App size ¹ | 62 MB | 3 MB |

Nothing failed and no round crashed. The camera tests were left out, and the zoom transition is not possible. Memory at the end grew from 483 MB in the run before, most likely because the pictures now stay in memory.

## Where the time goes

- **Big texts.** Blood Native, `src/wire.ts` (*source*). `Writer.str` calls `encodeUtf8`, which pushes every byte by itself into an ordinary JavaScript array. `Writer.word` then packs them four at a time. It runs in Hermes, on the thread that also runs Blood. In a trial of the same loops in the Hermes command line, `encodeUtf8` was about 70% of it. It is not base64, and JSON quoting is a small part. The app itself was not profiled. The way out goes through `decodeUtf8`, which looks at every byte before it decodes. There is no way in 0.2.1 to hand over bytes. A service of about 15 lines of JavaScript that hands over 64 KB a frame removes most of the stop, not the work
- **Reading 500 small values.** Each is a call of its own, and Blood draws again for each answer (*source*)
- **Push and pop.** The long frame is always the one in which a push or pop starts. Blood's own thread was never late. On the main thread, React Native first mounts the new page in one go (`RCTPerformMountInstructions`). In a later turn react-native-screens changes the list of controllers twice: `setViewControllers:animated:NO`, then `pushViewController:` or `popViewController` (`RNSScreenStackView setPushViewControllers:`). For a pop it also takes a picture of the leaving page (`addSnapshotToView`). None of this is Blood Native's own code (*source*). Which part costs how much is not known: that needs Instruments. The Swift test calls the push before its clock starts, leaves out the first 300 ms after each push and pop, and pushes the same page again each time. So its 17 ms does not show that Swift has no such stop
- **Database.** Until now our test also stored one column more than the Swift and Expo apps did. That is our test's doing, and it is the same now. The rows go to JavaScript as JSON, and there every row is an `executeSync` of its own, with one call into native code (*source*: `SQLiteStatement.ts`). Swift calls SQLite directly. The test also notes how long expo-sqlite itself had the rows: about half of the time
- **Pictures a second time.** Our test's doing. expo-image keeps pictures only on disk unless told otherwise (`cachePolicy = .disk` in `ImageView.swift`), so each was read and decoded again. Swift and Expo kept them in memory. It is `memory-disk` now, which brought it from 255 to 193 ms
- **SVG.** react-native-svg parses each new path text again on the main thread and draws the whole layer again with CoreGraphics (*source*: `RNSVGPath.updateProps`, `drawRect`)
- **Changing text.** React Native draws each changed text again in `RCTParagraphComponentView` on the main thread (*source*). Only the text changes in our test; nothing cheaper was found

**Skia by name does not work as a canvas.** `@shopify/react-native-skia` 2.14.0 has a view, `SkiaPictureView`, but its picture is not a prop: it is made in JavaScript and set with `SkiaViewApi.setJsiProperty` (*source*). Blood can only draw the empty view. It would take a drawing layer in JavaScript, and Skia also wants Reanimated and Worklets installed. Not tried.

## Bugs and traps

| What | How to see it |
| --- | --- |
| **The keyboard goes away again as soon as the bar around the field moves.** The focus command works, and UIKit starts to show the keyboard. Blood then lifts the bar with `move_y`. A view with a background but no transform has its children beside it on iOS, not inside it. With the first transform, or an opacity below 1, React Native moves them inside: it removes the text field from the page and puts it back (*source*: `ViewShadowNode.cpp`, `formsStackingContext`; `sliceChildShadowNodeViewPairs.cpp`; `Differentiator.cpp`). A removed field loses the focus. It is React Native's rule, but React's `Animated.View` guards against it with `collapsable: false`, and Blood Native only does so for some of its own views, such as what can be pressed or dragged, not for `move_y`, `scale` or `opacity`. **Workaround:** `v.set_bool(v.parent(), native.K_COLLAPSABLE, false)` inside the moving view. With it the test passes | `ui.keyboard`: failed without that line, passes with it |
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
