# Dependencies

Exact versions are fixed in `package-lock.json`. The licence texts shipped with the app are in
`public/third-party-licenses.txt` (rebuild with `python scripts/make-notices.py`).

## Shipped with the app

| Package | Licence | Why |
|---|---|---|
| preact, @preact/signals | MIT | small UI library |
| dexie | Apache-2.0 | IndexedDB with migrations |
| @mediapipe/tasks-vision **0.10.34** | Apache-2.0 | pose detection. Pinned, see decision 0003 |
| barcode-detector, zxing-wasm | MIT (ZXing C++ is Apache-2.0) | barcode reading where the browser has none |
| leaflet | BSD-2-Clause | optional map |
| @fontsource/barlow, barlow-condensed | OFL-1.1 | self-hosted fonts |

## Build only

vite, @preact/preset-vite, @babel/core, vite-plugin-pwa, workbox-build, workbox-window, typescript, eslint,
typescript-eslint, prettier, @resvg/resvg-js (icons).

## Model file

`public/models/pose_landmarker_full.task`: MediaPipe Pose Landmarker (full) by Google, Apache-2.0.

## Data

| Data | Licence |
|---|---|
| BLS 4.0, Max Rubner-Institut (`src/data/foods.builtin.json`, built by `scripts/build-foods.py`) | CC BY 4.0, DOI 10.25826/Data20251217-134202-0 |
| Open Food Facts (looked up at runtime) | ODbL |
| OpenStreetMap tiles (route map, can be switched off) | ODbL |

`npm audit` on 2026-12-09: no findings in shipped packages. 4 moderate findings in build-only packages (minimatch, pulled in by workbox-build); they are not part of the app.
