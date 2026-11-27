# Tempo — Speedcubing Timer

A fast, quiet speedcubing timer in the structure of cstimer.net with a dark CubeDesk-style interface.
Everything runs in the browser: no account server, no database, no build-time backend.

## Features

- **Timer** — hold to arm, release to start, any key to stop. Optional WCA inspection (15s, +2 from 12s, DNF from 15s), configurable hold time, and a "hide time while solving" mode.
- **Sessions per event** — 13 events from 2x2x2 to 7x7x7, plus one-handed, blindfolded, Pyraminx, Skewb, Megaminx, Square-1 and Clock. Switching event opens that event's own session, so a session's solves and averages never mix events.
- **Rolling averages** — per-solve Ao5 in the solve list, plus quick Ao5/12/50/100 under the timer and best Ao5/12/50/100 in the right rail. Clicking a best average opens the solves that made it, and any of those times opens its scramble and cube preview.
- **Scramble preview** — a live cube net of the current scramble docked bottom-right, and one in each solve's detail view.
- **Reconstructions** — attach a step-by-step reconstruction (Cross, F2L 1–4, OLL, PLL for 3x3; a single step for other events) to any past solve. Each step gets a move count, an efficiency score against a benchmark, and your own 1–5 rating; the whole solve gets TPS, pre-solve rotations, an "areas to improve" list and a solved/unverified check against the scramble.
- **OLL/PLL recognition** — the reconstruction editor identifies the case from the algorithm you type (by cube state, not by string matching), reports setup rotations and AUFs before/after it, and offers alternate algorithms for that case.
- **Stats page** — best, mean, median, worst, standard deviation, DNF/+2 counts, a time histogram, times over the session with the mean line, best averages with their solve ranges, and first-half vs second-half improvement.
- **Settings page** — accent colour (six presets or any colour), a background tint that washes that colour through the page and cards, inspection, hold time, hide-while-solving, and the account section.
- **Local accounts** — create an account or sign in with a name and password. Passwords are salted and SHA-256 hashed with WebCrypto. Each account keeps its own sessions, solves and settings; guests keep theirs.

## Requirements

- Node 18+ (developed on Node 26) and npm.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
```

Production build and local preview:

```bash
npm run build        # tsc --noEmit && vite build -> dist/
npm run preview
```

## Deploy

The app is a static single-page bundle, deployed to Freebuff Sites behind a tiny Worker that serves
the built assets and falls back to `index.html` for client-side routes.

- `deploy.json` — the Sites deploy manifest: `sites/worker.js` as the entry module, `dist/` as the
  asset directory, `spa: true`, and the compatibility date.
- `sites/worker.js` — `env.ASSETS.fetch(request)`; there are no server routes, so everything is static.

To deploy: build first, then hand `deploy.json` to the Sites deployer (Freebuff → Publish, or the
`sites_deploy` tool in the Freebuff desktop app), targeting the preview environment before production.

```bash
npm run build
# then deploy with manifestPath ./deploy.json
```

`dist/` is git-ignored; the deployer uploads it from the working tree. The deployed site is public and
has no backend of its own — accounts created there live in that browser's localStorage, exactly like
they do locally, and data does not sync between the local dev server and the deployed origin.

## Project layout

```
src/
  App.tsx                  shell: views, sessions, account switching, theme variables
  components/
    TimerStage.tsx         timer state machine, scramble, quick averages, preview dock
    Sidebar.tsx            sessions and solves, per-solve detail
    StatsRail.tsx          right-rail stats, clickable best average and best solve
    StatsPage.tsx          full statistics page
    SettingsPage.tsx       colour, timer options, account
    AuthPanel.tsx          sign in / create account
    ReconstructionModal.tsx step editor, insights, OLL/PLL recognition
    CubePreview.tsx        SVG cube-net renderer
    EventMenu.tsx          event dropdown
  lib/
    cube.ts                NxN sticker simulation (wide moves, slices, rotations)
    scramble.ts            random-move scrambles per event
    stats.ts               WCA averages, best-average windows, histogram, median, improvement
    store.ts               localStorage persistence, per-account database keys
    auth.ts                local accounts, salted SHA-256 password hashing
    theme.ts               accent presets, HSL derivation for the page palette
    recognize.ts, algs.ts  OLL/PLL case library and recognition
    analysis.ts            move counting, efficiency, reconstruction analysis
```

## Notes and limits

- **Data lives in this browser.** Sessions, solves and settings are in `localStorage` under
  `tempo.db.v1` (guest) or `tempo.db.v1:u:<id>` (account).
- **Accounts are local profiles, not authentication.** They keep profiles apart on one device; anyone
  with access to the browser can read them. There is no server-side account, e-mail or recovery.
- **Scrambles are filtered random-move sequences**, not random-state, and they are not WCA-official
  scrambles — fine for practice, not for records.
- **OLL/PLL coverage** is 51 of 57 OLL cases and 20 of 21 PLL cases. Cases whose standard algorithms
  need whole-cube rotations were left out because the F2L check cannot verify them.
