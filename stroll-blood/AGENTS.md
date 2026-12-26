# Stroll in Blood

- `src/motion.blood`: springs as formulas of time. `src/world.blood`: people, state and every pose. `src/act.blood`: what each message does. `src/pages.blood`, `src/sheets.blood`, `src/main.blood`: drawing only.
- `src/art_data.blood` is written by `node art/build.mjs` from the folder above. Don't edit it.
- `blood check` compiles everything. `npm test` only compiles what the tests reach.
- `npm run build:web -- <folder>` exports the browser build. `demo/build.sh` puts it in `docs/blood`.
