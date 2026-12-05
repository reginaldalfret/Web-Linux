# Phase 30 — Test Results Summary

## 1. Unit & Integrity Suites (`node --test`) — 28 / 28 Passed
| Suite | Tests | Result | Notes |
|---|---:|---|---|
| `tests/phase30/network-safety.test.mjs` | 7 | PASS | Default off, missing URI, invalid URI, insecure `ws://` remote rejection, `wss://` allow, loopback opt-in gating, credential rejection |
| `tests/phase30/opfs-crash-recovery.test.mjs` | 9 | PASS | Clean commit, faults after data flush / dirty meta / during map write / after map flush / during clean meta, corrupt map CRC rejection, corrupt meta fallback, quota & empty OPFS |
| `tests/phase30/browser-compatibility.test.mjs` | 1 | PASS | Functional probes for all 9 capabilities returning `SUPPORTED`/`DEGRADED`/`UNAVAILABLE` |
| `tests/phase30/jitcache-integrity.test.mjs` | 5 | PASS | Snapshot/restore, bad MAGIC/VERSION rejection, corrupt index bounds & truncation rejection, LRU compaction, quota budget |
| `tests/boot-preflight.test.js` | 1 | PASS | 8 runtime binary assets & magic bytes |
| `tests/cryptographic-integrity.test.js` | 1 | PASS | Kernel/initrd SHA-256 & tamper detection |
| `tests/manifest-validation.test.js` | 1 | PASS | 5 distribution manifests |
| `tests/runtime-foundations/cow-rootfs.test.js` | 1 | PASS | 8 COW rootfs checks |
| `tests/runtime-foundations/opfs-durability.test.js` | 1 | PASS | 7 OPFS durability checks |
| `tests/runtime-foundations/range-disk.test.js` | 1 | PASS | 4 HTTP Range block source checks |

## 2. Live Browser E2E Hardening (`tests/phase30/e2e-hardening.mjs`) — Passed
- **Offline default** (`http://localhost:3000/`): `boot = 61,098 ms`, `networkConnected = false`, `linuxOs.net_connected() = false`, all 9 capabilities `SUPPORTED`.
- **Explicit local loopback opt-in** (`?netRelay=ws://127.0.0.1:8081&allowLocalRelay=1`): `boot = 58,797 ms`, `networkConnected = true`, `false` after `shutdown()`.
- **Un-opted-in loopback rejection** (`?netRelay=ws://127.0.0.1:8081`): `boot = 56,072 ms`, `networkConnected = false`, `linuxOs.net_connected() = false`.

## 3. Build & Syntax Verification — Passed
- `node --check apps/web/public/linux.js` (exit 0)
- `node --check apps/web/public/disk-worker.js` (exit 0)
- `node --check apps/web/public/jitcache.js` (exit 0)
- `npx tsc --noEmit` + `npm run build` in `apps/web` (exit 0)
- `scripts/verify-deployment-headers.mjs http://localhost:3000` (all 3 endpoints `[PASS]`)

## 4. Browser Environment Coverage
- **Microsoft Edge (Chromium)**: Passed all E2E & 6-distribution tests.
- **Mozilla Firefox**: Blocked / Not Installed (`C:\Program Files\Mozilla Firefox\firefox.exe` absent).
