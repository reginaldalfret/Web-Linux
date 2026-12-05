# Phase 31 — Offline Capability Report

## 1. What Works Offline

Once the Service Worker activates on an initial online visit, the following layers are stored in CacheStorage and served offline:

1. **Application Shell (`weblinux-shell-*`)**
   - `./`, `./index.html`, `./manifest.webmanifest`, `./icons/icon-192.png`, `./icons/icon-512.png`, `./icons/icon-512-maskable.png`, and hashed Vite JS/CSS bundles in production builds (`dist/precache-manifest.json`).
2. **Linux/WASM Runtime Core (`weblinux-runtime-*`)**
   - `vmlinux-wasm64_nommu.wasm` (`7,380,050` bytes), `initramfs-wasm64_nommu.cpio.gz` (`15,064,075` bytes), `linux.js`, `linux-worker.js`, `disk-worker.js`, `display.js`, `gpu-exec.js`, `jitcache.js`, `vdec.js`, `vdec-worker.js`, `hostopen.js`, `audio.js`, `audio-worklet.js`, `background.js`, `watchdog.js`, `plasma.js`, `splash.js`, `rvgpu-worker.js`, `vrend/vrend.js`, `vrend/vrend.wasm`, `rv.sha256`.
3. **Distribution Manifests (`weblinux-manifests-*`)**
   - `debian.json`, `ubuntu.json`, `arch.json`, `fedora.json`, `kali-lab.json` are precached on SW install and refreshed stale-while-revalidate when online.
4. **Already-Cached OPFS Guest Disks**
   - Any distribution whose disk state has already been persisted in OPFS runs offline; uncached remote `/disk/` byte ranges require network connectivity.

## 2. Live Offline E2E Verification (Microsoft Edge)

Measured in [`tests/phase31/pwa-e2e.mjs`](../../tests/phase31/pwa-e2e.mjs) via `browser.setOffline(true)`:
- **Offline reload latency:** `274 ms`
- **`isOnline` state:** `false` (`PwaStatusBar` reflects Offline state)
- **`crossOriginIsolated` offline:** `true` (COOP/COEP headers preserved)
- **Offline asset fetches from SW cache:**
  - `/runtime/vmlinux-wasm64_nommu.wasm`: `200 OK` (`7,380,050` bytes)
  - `/runtime/initramfs-wasm64_nommu.cpio.gz`: `200 OK`
  - `/linux.js`: `200 OK`
  - `/manifests/debian.json`: `200 OK`
