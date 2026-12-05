# Phase 31 — Security & Deployment Report

## 1. Cross-Origin Isolation & Headers

- Vite dev and preview servers in [`apps/web/vite.config.ts`](../../apps/web/vite.config.ts) preserve `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` across all routes, including `sw.js`, `manifest.webmanifest`, and `precache-manifest.json`.
- `scripts/verify-deployment-headers.mjs http://localhost:3000` verified `HTTP 200` on `/`, `/runtime/vmlinux-wasm64_nommu.wasm`, and `/manifests/debian.json`.
- Live Edge E2E confirmed `window.crossOriginIsolated === true` and `typeof SharedArrayBuffer === 'function'` both online and offline after SW reload.

## 2. Guest Network Isolation Default

- Guest networking remains **disabled by default** (`networkConnected === false` verified during live Debian boot in `tests/phase31/pwa-e2e.mjs`).
- All 7 Phase 1 relay security tests (`relayConfig.test.mjs`) passed (`missing relay rejected without localhost fallback`, `insecure ws:// remote rejected`, `embedded credentials rejected`).

## 3. Production Build Packaging

- `npm run build` in `apps/web` sets `build.copyPublicDir: false` and selectively copies `public/` into `dist/` while excluding multi-GB `public/disk/` images, preventing deployment bundle bloat (`dist/disk` verified absent in `Phase 31.4`).
- `dist/precache-manifest.json` (`version: "v31-3c4f971c"`) tracks hashed shell bundles for deterministic SW cache invalidation.
