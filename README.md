# Tempo — Speedcubing Timer

A fast, quiet speedcubing timer in the structure of cstimer.net with a dark CubeDesk-style interface.
The timer works entirely in the browser; accounts and cross-device sync are served by a small
Cloudflare Worker with a D1 database.

## Features

- **Timer** — hold to arm, release to start, any key to stop. Optional WCA inspection (15s, +2 from 12s, DNF from 15s), configurable hold time, and a "hide time while solving" mode.
- **Sessions per event** — 13 events from 2x2x2 to 7x7x7, plus one-handed, blindfolded, Pyraminx, Skewb, Megaminx, Square-1 and Clock. Switching event opens that event's own session, so a session's solves and averages never mix events.
- **WCA random-state scrambles** — generated in the browser by [cubing.js](https://js.cubing.net/cubing/scramble/), the TNoodle-derived generator the WCA ecosystem uses: the position is drawn uniformly instead of by a run of random turns, and the notation is TNoodle's (`Rw2`, `(1,0) /`, clock pins). The event rules follow the WCA's, including random-move counts for the puzzles where random-state is impractical.
- **Export** — download every solve as JSON (a complete backup: sessions, solves, scrambles, reconstructions, settings and learned cases) or as CSV (one row per solve with its event, date, time, penalty and scramble, ready for a spreadsheet). Both are generated on the device, so they work offline and without an account.
- **Offline first** — the built app is an installable PWA that precaches its shell and the scramble generator, keeps unsent account saves on the device until the connection returns, and holds a screen wake lock while the timer is armed or running.
- **Rolling averages** — per-solve Ao5 in the solve list, plus quick Ao5/12/50/100 under the timer and best Ao5/12/50/100 in the right rail. Clicking a best average opens the solves that made it, and any of those times opens its scramble and cube preview.
- **Scramble preview** — a live cube net of the current scramble docked bottom-right, and one in each solve's detail view.
- **Reconstructions** — attach a step-by-step reconstruction (Cross, F2L 1–4, OLL, PLL for 3x3; a single step for other events) to any past solve. Each step gets a move count, an efficiency score against a benchmark, and your own 1–5 rating; the whole solve gets TPS, pre-solve rotations, an "areas to improve" list and a solved/unverified check against the scramble.
- **OLL/PLL recognition** — the reconstruction editor identifies the case from the algorithm you type (by cube state, not by string matching), reports setup rotations and AUFs before/after it, and offers alternate algorithms for that case.
- **Stats page** — best, mean, median, worst, standard deviation, DNF/+2 counts, a time histogram, times over the session with the mean line, best averages with their solve ranges, and first-half vs second-half improvement.
- **Settings page** — accent colour (six presets or any colour), a background tint that washes that colour through the page and cards, inspection, hold time, hide-while-solving, and the account section.
- **Accounts** — sign in with Freebuff (Google, GitHub or Apple) from any device. Your sessions, solves and settings are stored server-side under your account and load on every device you sign in on. Guests keep their data in the browser only, and the first sign-in on a device moves that guest data onto the account.

## Requirements

- Node 18+ (developed on Node 26) and npm.

## Run the UI only

```bash
npm install
npm run dev          # http://localhost:5173
```

This is enough for the timer, sessions, stats and settings. There is no real Worker on that port,
so Freebuff sign-in is unavailable; the dev server answers `/api/me` and `/api/state` with a small
fake account instead (next section).

## Waste-free build inputs: the scramble generator

`scripts/copy-cubing.mjs` copies the *import closure* of `cubing/scramble` from
`node_modules/cubing/dist/lib/cubing` into `public/cubing/`: it walks every relative path quoted in
the sources, which follows static imports, the `import(...)` calls for the per-puzzle solvers, and
the worker script cubing.js spawns through `new URL('./chunks/inside-*.js', import.meta.url)`. That
is 32 files / 1.5 MiB instead of the package's 2.3 MiB, and the whole folder is precached by the
service worker, so every file left out is download and cache space saved on a phone. The handful of
bare imports cubing.js leaves behind (`random-uint-below`, `cubing/alg`, `cubing/puzzles`) are
rewritten to relative paths so plain browser module loading resolves them.

cubing.js builds its scramble worker from a URL relative to the file that spawns it, so the folder
has to stay together exactly as shipped — bundling it through Vite would rewrite those paths.
`npm run copy:cubing` does the work; `npm run dev` runs it first and `npm run build` runs it between
the checks and `vite build`. The output is gitignored.

Trimming is a build risk, so `npm run check:cubing` guards it: it recomputes the closure from the
installed package and requires every one of those files in `public/cubing/`, verifies that every
import inside the copy resolves inside the copy (and that no bare specifier is left), and then
generates a scramble for each of the 13 events from the copied files. That last step is what catches
a file no import statement mentions — a chunk the worker loads by URL, for example — so a cubing.js
upgrade that moves or renames something fails the build instead of silently breaking one event's
scrambles. `npm run build` runs it right after the copy.

The closure itself is defined once, in `scripts/cubing-closure.mjs`, which both `copy:cubing` and
`check:cubing` import, so what gets copied and what gets verified cannot drift apart. Each event is
generated under a timeout (30 s; `CUBING_CHECK_TIMEOUT_MS` overrides it), and the check ends the
process with a status either way — cubing.js keeps worker threads alive, so a stalled generator must
fail the build rather than hold it open.

The app imports it lazily as `/cubing/scramble/index.js` (`randomStateScramble` in
`src/lib/scramble.ts`), so nothing of it is downloaded until a scramble is needed, and it loads from
Tempo's own origin — which is what lets the service worker precache it for offline use. If the
generator cannot load, the timer keeps working with the random-move fallback and says so rather
than pretending the scramble is random-state.

## Offline, installing, and the save queue

`vite-plugin-pwa` turns the production build into an installable app: `manifest.webmanifest`,
the app icons (`icon.svg`, plus `icon-192.png` and `icon-512.png` for Android and desktop, and
`icon-180.png` as the opaque `apple-touch-icon` iOS uses), and a Workbox service worker that
precaches the chunks and the whole `/cubing/` folder
(the wasm is inlined in those chunks, so the folder is all it needs). `/api/*` and `/auth/*` are
excluded from the cache, so account traffic always reaches the Worker.

A publish reaches the app on the next load, and never by reloading the page: nothing in the app
calls reload, and the worker installs with `skipWaiting` and `clientsClaim`, so an open tab keeps the
code it already loaded — including a solve in progress — while the new worker takes over behind it.
Navigations are served network-first (3 s timeout) instead of from the precached shell, because
assets are content-hashed: current HTML is what pulls current code, so the first load after a deploy
runs the published build. The precached `/index.html` answers only when the network fails or times
out, which is what keeps the timer usable offline.

Two Workbox defaults have to be switched off for that order to hold. `navigateFallback` and the
precache route's `directoryIndex` mapping (which makes `/` resolve to the precached `index.html`)
both register ahead of runtime-caching routes, so either one would answer navigations from the cache
and make a deployment invisible until the tab was closed. The offline shell is declared as
`precacheFallback` on the navigation route instead.

`npm run check:sw` guards that in the build output, so a Workbox option change cannot quietly undo
it. It reads `dist/sw.js` and the registration script `index.html` loads, and fails the build if a
navigation is answered by anything but the network-first route into `tempo-pages` (a cache-first
handler, a `NavigationRoute`, a restored `directoryIndex`), if the route stops falling back to the
precached `/index.html`, if the worker stops calling `skipWaiting()` or `clientsClaim()` — both are
needed for a new worker to take over behind an open tab — or if the generated registration ever
calls `location.reload()`, `location.replace()`, `history.go()` or anything else that would throw the
page away mid-solve. `npm run build` runs it between `vite build` and the Worker bundle;
`SW_CHECK_DIR` points it at a different output directory.

The cache name, timeout, offline fallback and the two takeover flags are defined once, in
`scripts/service-worker-contract.mjs`: `vite.config.ts` builds from it and `check:sw` requires those
values in the generated worker, so the check cannot pass by repeating a name the app no longer uses.

Offline writes survive a reload. Before a save goes out, the payload is written to
`localStorage` under `tempo.pending-save.v1`; it is cleared only once the Worker accepts it. While a
queued save exists the app retries on the `online` event and every 15 seconds, and the sync pill
reads `Saving…`, `Synced`, `Offline` or `Not saved` accordingly.

While the timer is arming or running, `src/lib/wakeLock.ts` holds a Screen Wake Lock so a phone does
not dim mid-solve; the lock is released when the timer returns to idle, and requested again when the
tab becomes visible. Browsers without the API simply keep their normal screen timeout.

## Test the signed-in merge locally

`dev/fake-account.ts` is a dev-server-only plugin (serve mode, never part of a build) that
impersonates an account, so the merge between signed-out work and an existing account can be
exercised without real auth. Payloads live in memory for the life of the dev server, and a cookie
(`tempo_dev_sub`) remembers who is signed in.

```bash
# become an account, then give it the payload it already has on the server
curl -X POST localhost:5173/api/dev/signin -H 'content-type: application/json' -d '{"sub":"dev-alice"}'
curl -X PUT  localhost:5173/api/state -H 'content-type: application/json' --data-binary @account.json

curl -X POST localhost:5173/api/dev/signout              # back to a guest
curl        'localhost:5173/api/dev/state?sub=dev-alice' # inspect what is stored
curl -X DELETE 'localhost:5173/api/dev/state?sub=dev-alice'
```

Reload the page after changing the cookie: the app asks `/api/me` and `/api/state` once per load.

For a quick regression check that needs neither the dev server nor a browser, run:

```bash
npm run check:merge
```

That script bundles `src/lib/store.ts` and replays the boot and save sequence with fixtures — an
existing account copy, a stale cached copy of it, and work done while signed out. It exits non-zero
if the fold stops carrying solves or learned cases across, if a case unmarked elsewhere is restored
from the cache, or if the signed-out copy is emptied before the account has accepted the write.

## Run the full app (Worker + database + accounts)

The Worker serves the built assets plus `/auth/freebuff/*` and `/api/*`, with a local D1 database.
Port 8788 is used because the development OAuth callback is registered for it.

```bash
npm run build        # tsc, vite build into dist/, then bundles the worker
npm run dev:worker   # wrangler dev on http://127.0.0.1:8788
```

Configuration lives in `wrangler.toml`: the asset binding, `run_worker_first`, the local D1 binding
and the **development** public auth variables. The production client ID is injected by the platform
on deploy — never point a local build at the production client.

## Deploy

The app is a static bundle plus a Worker, deployed to Freebuff Sites.

- `deploy.json` — Sites manifest: `sites/worker.bundle.js` as the entry module, `dist/` as assets, `spa: true`.
- `sites/worker.js` — source for the Worker: Sign in with Freebuff, the state API, static assets last. `npm run build:worker` bundles it (dependencies must be bundled locally; the deployer does not run npm).
- Platform-injected values: `FREEBUFF_CLIENT_ID`, `FREEBUFF_ISSUER`, `APP_ORIGIN`, and the `DB` D1 binding.

```bash
npm run build
# then deploy with manifestPath ./deploy.json (Freebuff → Publish, or the `sites_deploy` tool)
```

## Server API

| Route | Method | Behaviour |
| --- | --- | --- |
| `/auth/freebuff/{signin,callback,signout,session}` | — | Provided by `@freebuff/auth`; sign out is a POST with a `returnTo` field. |
| `/api/me` | GET | `{ user }` or `401 {"error":"sign-in-required"}`. |
| `/api/state` | GET | The account's saved database, or `payload: null` if it has never synced. `401` when signed out. |
| `/api/state` | PUT | Replaces the account's database. Requires a session and a same-origin request (`403` otherwise), rejects bodies over 2 MB and invalid JSON. |

Storage is one D1 row per account: `user_state (sub PRIMARY KEY, payload TEXT, updated_at INTEGER)`,
created on first use. Rows are keyed only by the verified `user.sub`; no identifier is accepted from
the request body. Every `/api/*` response is `Cache-Control: private, no-store`.

## Project layout

```
src/
  App.tsx                  shell: views, server session, state sync, theme variables
  components/
    TimerStage.tsx         timer state machine, scramble, quick averages, preview dock
    Sidebar.tsx            sessions and solves, per-solve detail
    StatsRail.tsx          right-rail stats, clickable best average and best solve
    StatsPage.tsx          full statistics page
    SettingsPage.tsx       colour, timer options, account
    AuthPanel.tsx          Sign in with Freebuff
    ReconstructionModal.tsx step editor, insights, OLL/PLL recognition
    CubePreview.tsx        SVG cube-net renderer
    EventMenu.tsx          event dropdown
  lib/
    remote.ts              /api/me and /api/state client helpers
    cube.ts                NxN sticker simulation (wide moves, slices, rotations)
    scramble.ts            cubing.js random-state scrambles, random-move fallback
    stats.ts               WCA averages, best-average windows, histogram, median, improvement
    store.ts               localStorage cache, per-account keys, session activation
    theme.ts               accent presets, HSL derivation for the page palette
    recognize.ts, algs.ts  OLL/PLL case library and recognition
    analysis.ts            move counting, efficiency, reconstruction analysis
sites/worker.js            Worker source (auth + state API + assets)
wrangler.toml              local Worker, D1 and development auth config
deploy.json                Sites deploy manifest
```

## Notes and limits

- **Signed in:** the account is a Freebuff account. Your database lives in D1 under your `sub`; this browser keeps a local cache keyed by the same id, and unsynced changes are pushed a moment after you stop changing anything (watch the "Synced" pill in the top bar). The OLL/PLL cases marked learned travel in the same payload, so they follow you between devices — marking and unmarking both.
- **Guest:** sessions and learned cases live in `localStorage` under `tempo.db.v1` only. Signing in folds them into the account: solved sessions are appended under a "(signed out)" name and learned cases are added to the account's list. The signed-out copy is emptied once that save succeeds, so the next account signing in on this browser does not inherit it. The browser-only `tempo.algs.learned.v1` key from earlier versions is folded in and removed on first load.
- **Removals win:** the account copy from the server is the base of the merge, so a case unmarked on any device stays unmarked; only signed-out work is added on top.
- **Scrambles are TNoodle-style, not official competition scrambles.** cubing.js is the TNoodle-derived generator the WCA ecosystem uses: it draws random-state positions and writes them in TNoodle's notation, with the WCA's random-move counts where random-state is impractical (6x6x6 and 7x7x7). They are not the output of a delegate's TNoodle for a competition. A scramble badged `random-move fallback` — because the generator could not load or did not answer within 4 s — is plain random turns and is practice-only.
- **OLL/PLL coverage** is complete: all 57 OLL cases and all 21 PLL cases. Each algorithm is rotation-free, so the F2L check can verify that it solves the case it is filed under.
- **One row per account** is deliberate: the whole database is a few kilobytes, so the sync is a single read or write rather than a merge protocol. Two devices editing at once resolve last-write-wins.
