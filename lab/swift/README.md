# Lab Swift

The control app of [the lab](../SPEC.md): the same tests with Apple's own tools, SwiftUI and UIKit. If something breaks here too, it is Apple's.

```sh
brew install xcodegen
xcodegen
```

Then open `LabSwift.xcodeproj` in Xcode 26 or later and run it. For a phone, choose your team under Signing. Builds for the simulator need no team, but leave signing on: with `CODE_SIGNING_ALLOWED=NO` the keychain test fails.

| Folder | What |
| --- | --- |
| `Sources/App` | The start and the list of tests |
| `Sources/Core` | Runner, results, collector, frame clock, test page. `Catalogue.swift` is written by `node catalogue.gen.mjs` |
| `Sources/Tests` | The tests. `Registry.swift` says which code runs which id |

Some tests run more than one way and save each as its own entry:

| Entry | Way |
| --- | --- |
| `glass.fade-out` | UIKit's `UIGlassEffect`, the parent's opacity set on every frame, as Reanimated, Flutter and Blood do |
| `glass.fade-out@coreanimation` | The same glass, faded by one `UIView.animate` |
| `glass.fade-out@swiftui` | SwiftUI's `glassEffect` |

Frame times come from a `CADisplayLink` on the main thread. What Core Animation runs in the render server can be smoother than they say (`motion.busy`, `share.push`) or, when the graphics chip is the limit, rougher (`gpu.*`). The notes of each result say so.
