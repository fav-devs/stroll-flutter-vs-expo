# What we met in Blood and Blood Native

Blood 0.0.23, blood-native 0.2.1, Expo 58.1.5, React Native 0.88.2. Written while building this app on Linux: the compiler, the tests in Blood, `expo prebuild`, `expo export` and the browser build were run here. **Nothing below was seen on an iPhone.** Lines marked *source* were read in the code of the package, not seen running.

## Bugs and traps

| What | How to see it |
| --- | --- |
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
- **Wide color.** `Color` is 32-bit sRGB. [A prop with a color space, on iOS only, not yet seen on a phone]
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
- Tests in Blood play whole pages of an iPhone on Linux, in seconds: taps, drags, events of native views, answers of modules, time. All 118 pages are opened that way
- The tests refuse two views with the same key, and props that aren't JSON
- A request, timer or listener lives as long as you draw it. Cancelling is not drawing it, and the server saw the cancelled request
- Error messages of the compiler say what to write instead
- `std.json` reads into structs and gives an ordinary error for cut-off JSON
- The whole app compiles in seconds
