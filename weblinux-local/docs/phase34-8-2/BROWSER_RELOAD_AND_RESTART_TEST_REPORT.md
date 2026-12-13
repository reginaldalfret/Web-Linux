# Browser Reload and Restart Test Report

Source: `docs/phase34-8-2/results/persistence-e2e.json` (Next.js `next start -p 3104`).

- **Hard Browser Reload (`page.reload()`):** **6/6 distributions** persisted in Edge and **6/6** in Chrome.
- **Stop & Start Linux (`stopStartPersisted`):** **PASS** in Edge and Chrome.
- **Disposable Cache Clear + Full Browser Restart (`ctx.close()` -> relaunch `launchPersistentContext`, `browserRestartPersisted`):** **PASS** in Edge and Chrome.
- **Runtime / Hydration Errors:** `0` in Edge and `0` in Chrome.
