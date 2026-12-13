# Service Worker and Offline Behavior Report

Source: `apps/web/public/sw.js`, `apps/web/src/app/precache-manifest.json/route.ts`, and `docs/phase34-8-1/results/routes-visual-security.json`.

- **Registration & Control:** In both **Microsoft Edge** and **Google Chrome**, `/sw.js` registered at root scope (`http://127.0.0.1:3103/`), reached `activeState: "activated"`, and controlled the page (`controlled: true`).
- **Offline Shell Reload (`context.setOffline(true)`):** Reloading `/` while offline succeeded (`offlineShellOk: true`) in both Edge and Chrome, rendering the cached WebLinux application shell.
- **Offline Boundary:** Offline execution of uncached Linux distribution blobs requires those blobs to be pre-fetched into browser cache/OPFS while online; cached shell + cached assets operate offline cleanly.
