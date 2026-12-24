# Stroll, built twice

The same playful app in Flutter and in Expo (React Native), sharing one set of hand-drawn vector art.

[![Flutter on the left, Expo on the right, doing the same tour](docs/media/tour.gif)](docs/media/side-by-side.mp4)

Full videos: [side by side](docs/media/side-by-side.mp4), [Flutter](docs/media/flutter.mp4), [Expo](docs/media/expo.mp4). They were recorded one frame at a time, so they show the motion and not how fast either app runs.

| Folder | What it is |
| --- | --- |
| `docs/` | The built website: both apps live, side by side. Ready to host as it is. |
| `stroll-flutter/` | Flutter 3.50 app. Motion and state live in `lib/world.dart`. |
| `stroll-expo/` | Expo SDK 58 app. Motion and state live in `src/world.ts`. |
| `art/` | The drawings. `node art/build.mjs` rewrites `assets/art.json` in both apps. |
| `demo/` | The page around the two apps, the script that builds `docs/`, and the video recorder. |

## Put it online

`docs/` is plain files, so no build step is needed.

- **Cloudflare:** connect this repo and leave the build command empty. `wrangler.jsonc` already points at `docs/`. If you set it up as a Pages project instead, enter `docs` as the output directory.
- **GitHub Pages:** Settings > Pages > Deploy from a branch, then choose `main` and `/docs`.

To see it on your own computer:

```bash
npx serve docs
```

After changing either app, rebuild and commit `docs/`:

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

Tested in Chrome only. The Expo code also bundles for iOS and Android, but neither app has run on a device.

## Credits

Recreated as an experiment from a designer's "Leaderboards and badges" screen recording. All artwork here is redrawn. Fonts are Inter and Nunito, both under the SIL Open Font License.
