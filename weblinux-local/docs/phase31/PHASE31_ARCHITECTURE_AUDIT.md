# Phase 31 — PWA Architecture Audit

## 1. Existing Frontend & Runtime Entry Points
- **Build tool**: Vite 6.2.0 (`apps/web/vite.config.ts`) + React 19 + TypeScript 5.7 + Tailwind CSS v4. No existing PWA plugin (`vite-plugin-pwa`) is installed.
- **HTML entrypoint**: `apps/web/index.html` loads `/logo.png`, Google Fonts, and 8 core runtime scripts (`/linux.js`, `/jitcache.js`, `/display.js`, `/gpu-exec.js`, `/vdec.js`, `/hostopen.js`, `/audio.js`, `/background.js`) alongside `/src/main.tsx`.
- **Dynamic worker & Wasm graph**:
  - `WasmLinuxAdapter.ts` loads `/runtime/vmlinux-wasm64_nommu.wasm` (7.38 MB), `/runtime/initramfs-wasm64_nommu.cpio.gz` (15.06 MB), `/rv.sha256`, and distribution manifests `/manifests/*.json`.
  - `linux.js` spawns `/linux-worker.js` and `/disk-worker.js`.
  - `gpu-exec.js` spawns `/vrend/vrend.js` + `/vrend/vrend.wasm` (or `/rvgpu-worker.js`).
  - `vdec.js` spawns `/vdec-worker.js`; `audio.js` loads `/audio-worklet.js`.
- **Virtual Disk & Storage**:
  - `disk-worker.js` + `OpfsDurability.ts` manage OPFS virtual disks (`data`, `map` dual-generation slots, `meta` dual-slot CRC32) and fetch `/disk/...` chunks with HTTP `Range` (`206 Partial Content`) requests.
  - `jitcache.js` persists translated RISC-V Wasm modules in OPFS (`jitcache-<sha>.bin`).
- **Headers**: `apps/web/vite.config.ts` dev middleware sets `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, plus `Cross-Origin-Resource-Policy: cross-origin` and `Accept-Ranges: bytes` on `/disk/`.

## 2. PWA Integration Architecture Decision
1. **Zero-dependency custom Service Worker (`apps/web/public/sw.js`) + Vite build-time asset-list plugin**:
   - At `vite build`, a lightweight Vite plugin writes `/precache-manifest.json` containing the exact hashed `/assets/*.js` and `/assets/*.css` bundle URLs plus a deterministic build `version` hash.
   - Avoids overlapping third-party PWA libraries and preserves 100% control over `COOP`/`COEP`/`CORP`, `Range` request bypass, and session-safe updates.
2. **Strict Cache Boundaries**:
   - Cache namespaces: `weblinux-shell-<version>`, `weblinux-runtime-<version>`, `weblinux-manifests-<version>`.
   - **Bypassed completely**: all requests with a `Range` header, all `/disk/` URLs, all WebSocket (`ws:`/`wss:`) requests, and all cross-origin requests (except optional font CSS/woff2; never cache opaque responses).
3. **Safe Update Lifecycle**:
   - The new Service Worker **never** calls `skipWaiting()` automatically during install; it waits in `waiting` state until the user triggers `ACTIVATE_UPDATE` (when no Linux session is active, or after user confirmation).
4. **Honest Offline Readiness**:
   - Separates **App Shell Cached**, **Runtime Assets Cached**, **Manifest Available**, and **OPFS Disk Completeness** (`disk-worker` `present` / OPFS inspection + explicit "Prepare Offline" disk prefetch).
