# Stroll, built twice

The same app in Flutter and in Expo (React Native), sharing one hand-drawn vector art file.

| Folder | What it is |
| --- | --- |
| `stroll-flutter/` | Flutter 3.50 app. Motion and state live in `lib/world.dart`. |
| `stroll-expo/` | Expo SDK 58 app. Motion and state live in `src/world.ts`. |
| `art/` | The drawings. `node art/build.mjs` rewrites `assets/art.json` in both apps. |
| `demo/` | `bash demo/build.sh` builds both for web and puts them side by side in `demo/site`. |

## Run

Flutter (add `-d chrome` for web):

```bash
cd stroll-flutter && flutter pub get && flutter run
```

Expo (press `w` for web, or `i` / `a` for a simulator):

```bash
cd stroll-expo && npm install && npx expo start
```

Tested in Chrome only. The Expo code also bundles for iOS and Android, but neither app has run on a device.

## Credits

Recreated as an experiment from a designer's "Leaderboards and badges" screen recording. All artwork here is redrawn. Fonts are Inter and Nunito, both under the SIL Open Font License.
