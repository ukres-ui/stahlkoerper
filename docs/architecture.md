# Architecture

Stahlkörper is a static Progressive Web App. There is no server and no account. All data lives in IndexedDB on the
device.

## Stack

Vite, Preact with signals, TypeScript (strict, `noUncheckedIndexedAccess`), Dexie, vite-plugin-pwa (Workbox).
Camera counting uses MediaPipe Tasks Vision, barcode reading uses the native `BarcodeDetector` or ZXing as
WebAssembly. Routes are shown on OpenStreetMap raster tiles with Leaflet (can be switched off; then the route is drawn as plain SVG).

## Layers

```
src/ui         pages, components, styles, charts, effects
src/app        bootstrap, router, global state, side effects
src/data       database, repository (all writes), signal store, backup, built-in foods
src/services   thin adapters for browser APIs (camera, GPS, audio, speech, wake lock, pose, barcode, share)
src/domain     pure logic: plan, rep counter, XP, streaks, quests, badges, nutrition, GPS, forecast, ICS, GPX
src/i18n       all German texts and number formats
```

Rules:

- `domain` imports nothing from the other layers and never touches the DOM. It is the part to unit test.
- Browser APIs that depend on hardware are only used inside `services`. A later native wrapper only has to replace
  this folder.
- UI code never writes to the database directly. It calls functions in `data/repo.ts`, which save first and then
  refresh the in-memory signals in `data/store.ts`.
- Derived values (XP, level, streak, records, badge progress) are **computed from the raw entries** and never stored
  as truth. Deleting an entry therefore removes its XP.

## Navigation

Hash routing (`#/heute`, `#/training`, ...), so a static host needs no rewrite rules. Full screen views (player,
counter, run, scanner, timer) hide the tab bar. A leave guard asks before a running session is closed.

## Data model

See `src/domain/types.ts`. Every row has `id`, `createdAt`, `updatedAt` and a reserved `deletedAt`. A `day` key
(`YYYY-MM-DD`, local time) is fixed when the entry is created and never recalculated, so time zone changes do not move
history.

Running sessions are saved as drafts after every set or GPS point batch and can be resumed.

### Migrations

Never edit a released schema version in `data/db.ts`. Add `db.version(n + 1).stores(...).upgrade(...)` instead, so
existing user data survives updates.

## Offline and updates

The app shell, fonts, icons and the built-in food list are precached. The large camera and barcode binaries are cached
on first use. Product lookups use network first, map tiles cache first with a size limit. A new service worker waits
until the user accepts the update, and the prompt is hidden during a running session.

## Security

The production build adds a Content-Security-Policy meta tag: own origin only, plus `world.openfoodfacts.org` (and `de.openfoodfacts.org` as the second route for barcode lookups),
`images.openfoodfacts.org` and `tile.openstreetmap.org`. Texts from imports and from Open Food Facts are always
rendered as text. Imports are validated field by field and size limited (`domain/backup.ts`).

## Room for later features (chapter 16 of the brief)

| Idea | What is already in place |
|---|---|
| Heart rate strap | `CardioLog.avgHr`; add a sensor adapter in `services` |
| Voice coach | `services/speech.ts` and events from the player and counter |
| Sync | ids, `updatedAt`, `deletedAt` on every row; writes go through one repository |
| Native wrapper (Capacitor) | hardware access is isolated in `services` |
| More camera exercises | the rep counter takes plain measurements; add another detector with the same events |
| More languages | texts live in `src/i18n` |
| Progress photos | add a Dexie table with blobs in a new schema version |
| Light theme | already built; all colours are CSS variables |

None of these features is implemented.
