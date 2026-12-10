# Local testing

Everything here runs on this machine. No CI, no publishing, no network calls
except the app's own signaling relays.

## Commands

| Command | What it does |
|---|---|
| `npm run lint` | oxlint over the repo (generated bundles are ignored) |
| `npm run test` | Vitest unit tests (`src/**/*.test.ts`) |
| `npm run test:coverage` | Same, with v8 coverage for `src/lib` and `src/store` |
| `npm run test:e2e` | Playwright end-to-end suite against the dev server |
| `npm run test:visual` | Playwright visual-regression suite only |
| `npm run test:all` | lint + unit + e2e in one go |

## Layout

- `src/**/*.test.ts` — unit tests next to the code they cover.
- `tests/e2e/*.spec.ts` — Playwright specs.
- `tests/helpers.ts` — shared helpers (onboarding, error capture).
- `tests/p2p-flow.ts` — boots two isolated identities and connects them.
- `tests/e2e/visual.spec.ts-snapshots/` — visual baselines (review before updating).

Playwright runs two projects: `desktop` (1440×900) and `mobile` (Pixel 5).
The dev server is started automatically on port 1420 and reused if already up.

## The two-peer P2P test

`tests/e2e/p2p.spec.ts` drives the real thing: two browser contexts in one
Chromium process, two real identities, a real invite code, a real friend
request, a real message, and a real offline queue (network cut, message sent,
network restored, message delivered).

It depends on the signaling relays, so it is opt-in:

```powershell
$env:RASCALS_P2P='1'; npx playwright test tests/e2e/p2p.spec.ts --project=desktop
```

Without that variable the test is skipped, never faked. If a run fails, the
Connection doctor report (`Settings → Connection`) says which layer broke.

## Updating visual baselines

```powershell
$env:RASCALS_P2P='1'; npx playwright test --grep "@visual" --update-snapshots
```

Always look at the images before committing them — baselines that are accepted
without review hide regressions.

## Manual checks worth doing

- `npm run tauri dev` — window chrome, tray, notifications, acrylic.
- Settings → Connection → Connection doctor with a phone on the same network.
- A second real device: invite code, message, file, voice call.
