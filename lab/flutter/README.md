# Lab Flutter

The Flutter app of the [lab](../SPEC.md).

On a phone, from this folder. Once: open `ios/Runner.xcworkspace` in Xcode and choose your team under Runner, Signing & Capabilities. If Apple says the id `com.example.lab.flutter` is taken, change it there too, nothing else depends on it. Glass needs iOS 26. Take numbers from a release build only.

```sh
flutter build ios --profile                # with the profiler's hooks
flutter build ios --release                # what the numbers should come from
flutter run --release -d <phone>           # builds, installs and opens it; flutter devices lists the phones
```

The phone asks once whether the app may reach the local network. Allow it, then type the collector's address (`http://<your computer>:8790`) on the home page.

In a browser:

```sh
flutter build web --release --no-web-resources-cdn      # served by the collector at /app/flutter/
```

- `lib/tests/` has one file per group, `lib/core/` the runner, the frame clock, the collector client and saving.
- `ios/Runner/LabNative.swift` is the only native code: glass as a platform view and a few facts about the phone.
- `lib/core/catalogue.dart` is made from `../catalogue.mjs` by `node tool/catalogue.mjs`.
- `--dart-define=STAND_IN=true` draws boxes where glass would be, to look at the pages without an iPhone. Never for results.
