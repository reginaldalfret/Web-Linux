# Phase 31 — Test Results Summary

## 1. Unit & Integration Suite (`node --test`)

**Result:** `32/32` passed (`0` failed, `0` skipped)

- `tests/boot-preflight.test.js`: 8 runtime binary integrity checks — **PASS**
- `tests/cryptographic-integrity.test.js`: Kernel/initrd SHA-256 & tamper detection — **PASS**
- `tests/manifest-validation.test.js`: 5 distribution manifests — **PASS**
- `tests/phase30/*.test.mjs`: Capabilities (`3.1`), JIT cache (`4.1`–`4.5`), Relay security (`1.1`–`1.7`), OPFS durability (`2.1`–`2.5`) — **PASS**
- `tests/phase31/pwa-unit.test.mjs`: Manifest schema (`31.1`), PNG icon dimensions (`31.2`), SW Range/`/disk/`/safe-update (`31.3`), Production `dist/` precache & no-`disk` check (`31.4`) — **PASS**
- `tests/runtime-foundations/cow-rootfs.test.js` (`8/8`), `opfs-durability.test.js` (`7/7`), `range-disk.test.js` (`4/4`) — **PASS**

## 2. Live PWA E2E Suite (`tests/phase31/pwa-e2e.mjs`)

**Result:** `status: "ok"`, `errors: []`, `consoleErrors: []`
- `initialInstallAndPrecache`: `pass: true` (`swState: "active"`, `shellCached: true`, `runtimeCached: true`, `cachedManifests: 5`, `crossOriginIsolated: true`, `hasSharedArrayBuffer: true`)
- `httpRangeAndDiskBypass`: `pass: true` (`status: 206`, `contentRange: "bytes 0-127/323563"`, `byteLength: 128`, `diskCached: false`)
- `offlineReloadAndAssets`: `pass: true` (`isOnline: false`, `crossOriginIsolated: true`, `wasmOk: true`, `initrdOk: true`, `linuxJsOk: true`, `manifestOk: true`)
- `activeSessionProtectionAndBoot`: `pass: true` (`bootMs: 56112`, `updateBlockedDuringSession.applied: false`, `networkConnected: false`, `displayBackend: "webgpu"`)

## 3. Six-Distro Regression Sweep

**Result:** `6/6` passed (`debian-firefox`, `ubuntu-kde-epiphany`, `arch-kde`, `opensuse-tumbleweed-kde`, `fedora-kde`, `alpine-kde`), all `status: "ok"`.
