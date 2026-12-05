# Phase 31 — PWA Implementation Report

**Branch:** `phase-31-pwa`  
**Base Integration:** `origin/phase-30-runtime-hardening` (`5a0998dc`) + `feature/runtime-foundations` (`c393f68`)  
**Scope:** Installable Progressive Web Application shell, build-time precache manifest generation, Service Worker lifecycle, and minimal launcher/runtime status integration.

---

## 1. Summary of Changes

1. **Web App Manifest & Icons**
   - Added [`apps/web/public/manifest.webmanifest`](../../apps/web/public/manifest.webmanifest) with `display: "standalone"`, relative `./` `start_url` and `scope`, `theme_color: "#0b1220"`, `background_color: "#0b1220"`, and `192x192` / `512x512` / `512x512` maskable PNG icons.
   - Generated PNG icons from `apps/web/public/logo.png`:
     - [`apps/web/public/icons/icon-192.png`](../../apps/web/public/icons/icon-192.png) (`103,437` bytes, `192x192`)
     - [`apps/web/public/icons/icon-512.png`](../../apps/web/public/icons/icon-512.png) (`637,495` bytes, `512x512`)
     - [`apps/web/public/icons/icon-512-maskable.png`](../../apps/web/public/icons/icon-512-maskable.png) (`408,907` bytes, `512x512`, safe-zone padded)
   - Linked manifest, icons, `apple-touch-icon`, and `theme-color` metadata in [`apps/web/index.html`](../../apps/web/index.html).

2. **Service Worker & Precache Pipeline**
   - Implemented [`apps/web/public/sw.js`](../../apps/web/public/sw.js) with separate versioned caches (`weblinux-shell-*`, `weblinux-runtime-*`, `weblinux-manifests-*`).
   - Updated [`apps/web/vite.config.ts`](../../apps/web/vite.config.ts) with:
     - `build.copyPublicDir: false` + custom copy plugin excluding huge `public/disk/` images from `dist/`.
     - Build-time `dist/precache-manifest.json` generation (`version: "v31-<hash>"`) and dev-mode `/precache-manifest.json` middleware (`application/manifest+json` MIME header for `.webmanifest`).

3. **React PWA Manager & UI**
   - Created [`apps/web/src/runtime/usePwaManager.ts`](../../apps/web/src/runtime/usePwaManager.ts) exposing `window.weblinuxPwa` (`getState`, `promptInstall`, `requestPersistence`, `applyUpdate`, `refreshStorage`) and tracking `isStandalone`, `isOnline`, `canInstall`, `swState`, `cacheVersion`, `shellCached`, `runtimeCached`, `cachedManifests`, and `storage`.
   - Created [`apps/web/src/components/PwaStatusBar.tsx`](../../apps/web/src/components/PwaStatusBar.tsx) and wired it into [`apps/web/src/App.tsx`](../../apps/web/src/App.tsx) so the install/offline/OPFS/update controls appear on the launcher screen without obstructing the active KDE desktop.
