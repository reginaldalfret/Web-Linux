# Phase 31 — Service Worker Report

## 1. Architecture & Cache Strategy

Implemented in [`apps/web/public/sw.js`](../../apps/web/public/sw.js):

| Asset Class | Cache Namespace | Fetch Strategy | Notes |
|---|---|---|---|
| App shell & Vite assets | `weblinux-shell-<version>` | Network-first for navigations; cache-first for static assets | Navigation responses preserve COOP/COEP headers |
| WASM kernel, initrd, workers, `vrend` | `weblinux-runtime-<version>` | Cache-first with background/network fallback | Precached individually during `install` |
| Distribution manifests (`/manifests/*.json`) | `weblinux-manifests-<version>` | Stale-while-revalidate (precached on `install`) | Ensures offline distro list works immediately |
| Disk images & HTTP Range (`/disk/`, `Range` header) | **Never cached** | Direct network pass-through | Preserves `206 Partial Content` and `Content-Range` |
| External origins & non-GET | **Bypassed** | Direct network pass-through | Avoids cross-origin/proxy interference |

## 2. Safe Update Lifecycle (No Active-Session Disruption)

- `install` **never** calls `self.skipWaiting()` automatically.
- Waiting Service Workers are surfaced to `usePwaManager.ts`, which notifies `PwaStatusBar.tsx`.
- `window.weblinuxPwa.applyUpdate()` explicitly checks `isGuestSessionActive`:
  - During an active Linux session, it returns `{ applied: false, reason: "Active Linux session protected; shut down guest before applying update." }`.
  - When no guest is running, it posts `{ type: 'ACTIVATE_UPDATE' }` to the waiting worker, which calls `self.skipWaiting()`.

## 3. Verification

- Static unit test `Phase 31.3` in [`tests/phase31/pwa-unit.test.mjs`](../../tests/phase31/pwa-unit.test.mjs) verified `Range` bypass, `/disk/` bypass, `ACTIVATE_UPDATE`, and absence of `self.skipWaiting(` in `install`.
- Live E2E test in Edge confirmed:
  - `GET /disk/debian-13-firefox/manifest.json` with `Range: bytes=0-127` returned `HTTP 206`, `Content-Range: bytes 0-127/323563`, `128` bytes, and `diskCached: false`.
  - `applyUpdate()` returned `{ applied: false }` while Debian was running.
