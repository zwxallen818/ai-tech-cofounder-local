# AGENTS.md

## Cursor Cloud specific instructions

This is a local-first Electron desktop app ("Verdent — AI Technical Co-Founder"). It is a single-package project (not a monorepo) with no external services, databases, or containers required.

### Running the app

- **Dev mode**: `xvfb-run --auto-servernum npm run dev` (or set `DISPLAY=:99` with Xvfb running)
- Electron requires a display server; use Xvfb in headless environments
- State is persisted to a JSON file in `app.getPath("userData")` — no database setup needed

### Testing

- **Feature verification**: `npm test` — runs `scripts/verify-features.mjs` which validates features.json
- **E2E tests**: `xvfb-run --auto-servernum npm run test:e2e` — Playwright-based Electron smoke test
- **Lint**: `npm run lint` — currently a no-op placeholder

### Key paths

- `apps/desktop/main.js` — Electron main process entry
- `apps/desktop/preload.js` — preload script (contextBridge)
- `apps/ui/` — renderer (vanilla HTML/CSS/JS loaded via file://)
- `scripts/` — test and automation scripts

### Gotchas

- Xvfb is pre-installed on the VM (`/usr/bin/xvfb-run`). Always use `xvfb-run --auto-servernum` or start Xvfb manually before launching Electron.
- The E2E test (`scripts/e2e.mjs`) launches its own Electron instance via Playwright — it does not connect to a running dev instance.
- No production dependencies exist — all runtime code uses Node.js built-in modules; only devDependencies need installation.
