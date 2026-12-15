# Rascals — repo instructions for agents

Private peer-to-peer chat (WebRTC/trystero), Tauri desktop + Electron Linux builds, React 19 + Vite + Tailwind 4, zustand. See README.md for product/security model (SECURITY.md is authoritative for threat model).

## Verify (the check every change must pass, quoted in evidence)

```
npm run lint    # oxlint, must be clean
npm run test    # vitest unit tests (pure protocol/display logic)
npm run build   # tsc -b && vite build
```

Run all three after code changes; report exact commands + exit codes. Do NOT run `test:e2e`, `test:visual`, or `test:all` (`test:all` chains the Playwright e2e suite) — e2e is manual/user-run only. `npm run test` is safe: vitest runs in node environment, no browser provider configured.

## Workflow

- Worktree per task: `git worktree add ../worktrees/rascals-<task> -b feat/<task>` from repo root. Never commit directly on `main`.
- Local commits only after verify is green. Push/PR only on the user's explicit tap.
- Durable facts/decisions -> brain vault notes (`~/.claude/brain`), not new memory stores.
- UI changes follow the global design gate: tokens in DESIGN.md before code, look at rendered result in Brave via Browse (desktop + ~390px), no generic-template tells.
- Never read/print `.env`, tokens, keys, or signed-update secrets. `SECURITY.md` PoCs: reproduce before fixing, verify after.
