# Lab Flutter

The Flutter app of the [lab](../SPEC.md).

```sh
flutter run --release                                   # on a phone
flutter build web --release --no-web-resources-cdn      # served by the collector at /app/flutter/
```

- `lib/tests/` has one file per group, `lib/core/` the runner, the frame clock, the collector client and saving.
- `ios/Runner/LabNative.swift` is the only native code: glass as a platform view and a few facts about the phone.
- `lib/core/catalogue.dart` is made from `../catalogue.mjs` by `node tool/catalogue.mjs`.
- `--dart-define=STAND_IN=true` draws boxes where glass would be, to look at the pages without an iPhone. Never for results.
