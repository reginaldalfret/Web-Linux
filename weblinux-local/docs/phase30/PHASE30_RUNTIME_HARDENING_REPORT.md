# Phase 30 — Runtime Hardening & Public-Launch Readiness Report

## Branch & Reconciliation Summary
- **Integration Baseline (`origin/main`)**: `a8a99ba674f55a4446abe389681fc253589abc09`
- **Hardening Branch**: `phase-30-runtime-hardening`
- **Preserved Commits Cherry-Picked from `feature/runtime-foundations`**:
  - `a95db3e` (from `821420f`) — Phase 28C dynamic dual-GPU scheduler & D3D12 multi-adapter benchmark
  - `1f860be` (from `2fd4c7d`) — Phase 29 JIT distribution, startup parallelism & Plasma QML init
  - `26d3289` (from `4821957`) — Phase 29.1 consolidated `sysctl` tuning & Qt/QML config
  - `7f8f75e` (from `c393f68`) — Phase 30 GPU-accelerated KDE Plasma QRhi OpenGL via `rvgpu-0`
- **Phase 30 Hardening Commits**:
  - `183628b` — Phase 1: disable guest networking by default and enforce relay validation
  - `3861333` — Phase 2: implement dual-generation crash-safe OPFS block map recovery
  - `088c22a` — Phase 3: add functional capability probes and deployment header verifier
  - `d2a2c7a` — Phase 4: validate `jitcache` index bounds and track load/store telemetry
  - `f39ef39` — Phase 5: add live browser E2E hardening acceptance suite

---

## Status Classification

### Implemented
- **Phase 0**: Reconciled `origin/main` (`a8a99ba`) into `phase-30-runtime-hardening` and preserved 4 unmerged commits (`a95db3e`, `1f860be`, `26d3289`, `7f8f75e`) without discarding local working-tree files.
- **Phase 1 (Networking Safety)**:
  - Removed hardcoded `enableNetworking: true` and `ws://127.0.0.1:8081` from `apps/web/src/App.tsx` and `runtime/adapters/WasmLinuxAdapter.ts`.
  - Added `runtime/network/relayConfig.ts` (`validateRelayConfig`): disabled by default, requires explicit relay URI, enforces `wss://` for remote relays, rejects embedded credentials, permits loopback (`127.0.0.1`, `localhost`, `::1`) only when `allowLocalLoopback: true`, never falls back to insecure relays.
  - Updated `apps/web/public/linux.js` & `WasmLinuxAdapter.ts` so `networkConnected` tracks actual WebSocket `open` / `close` / `error` / `terminate()` state with bounded exponential backoff (`2s`–`30s`) and clean timer/socket teardown.
- **Phase 2 (OPFS Durability & Crash Recovery)**:
  - Identified and fixed the single-map overwrite hazard in `apps/web/public/disk-worker.js` and `runtime/storage/OpfsDurability.ts`: implemented dual-generation block map slots (`HEADING + (generation % 2) * place.byteLength`) paired with dual-slot metadata (`selectCrashSafeRecovery`), backward-compatible non-destructive upgrade of legacy single-slot disks, and strict CRC32 rejection of corrupted maps.
- **Phase 3 (Production Browser Compatibility)**:
  - Verified no production hosting config exists in the repo; added `scripts/verify-deployment-headers.mjs` and documented COOP/COEP/CORP/Range requirements in `docs/phase30/DEPLOYMENT.md`.
  - Added `runtime/capabilities/browserCapabilities.ts` (`probeRuntimeCapabilities`) integrated into `WasmLinuxAdapter.ts`, reporting `SUPPORTED` / `DEGRADED` / `UNAVAILABLE` via real functional probes for all 9 capabilities (`webAssembly`, `wasm64Memory64`, `sharedArrayBuffer`, `crossOriginIsolated`, `webGL2`, `webGPU`, `opfs`, `hardwareConcurrency`, `storageQuota`).
- **Phase 4 (JIT Cache Integrity)**:
  - Strengthened `apps/web/public/jitcache.js` `restore()` to bounds-check every active index slot (`offset >= 0`, `length >= 0`, `offset + length <= used`, `actualRecords === head[5]`) and added `jitcache.stats` (`bytesRestored`, `bytesStored`, `loadMs`, `rejected`, `compacted`).

### Tested and Passed
- **28 / 28 Node unit & integrity tests** (`node --test`):
  - `tests/phase30/network-safety.test.mjs` (7/7)
  - `tests/phase30/opfs-crash-recovery.test.mjs` (9/9)
  - `tests/phase30/browser-compatibility.test.mjs` (1/1)
  - `tests/phase30/jitcache-integrity.test.mjs` (5/5)
  - Existing suites: `boot-preflight.test.js`, `cryptographic-integrity.test.js`, `manifest-validation.test.js`, `cow-rootfs.test.js`, `opfs-durability.test.js`, `range-disk.test.js` (6/6)
- **Live Microsoft Edge E2E Hardening Suite** (`tests/phase30/e2e-hardening.mjs`):
  - Default offline boot (`61,098 ms`, `networkConnected=false`, no relay socket)
  - Explicit local loopback opt-in (`58,797 ms`, `networkConnected=true` connected, `false` after `shutdown()`)
  - Un-opted-in loopback rejection (`56,072 ms`, `networkConnected=false`)
  - All 9 capabilities verified `SUPPORTED` in Edge
- **Deployment Header Verification** (`scripts/verify-deployment-headers.mjs http://localhost:3000`):
  - HTTP 200 + `Cross-Origin-Opener-Policy: same-origin` + `Cross-Origin-Embedder-Policy: require-corp` verified on `/`, `/runtime/vmlinux-wasm64_nommu.wasm`, and `/manifests/debian.json`.
- **Six-Distribution Boot & Regression Sweep** on `phase-30-runtime-hardening`:
  - All 6 distributions (`debian-firefox`, `ubuntu-kde-epiphany`, `arch-kde`, `opensuse-tumbleweed-kde`, `fedora-kde`, `alpine-kde`) booted to `status=ok`, `jitEvict=0`, `p50=16.66–16.67 ms`, `exec=vrend`.

### Tested and Failed
- None in the Phase 30 hardening test suites. (Earlier in Phase 30 GPU work, `?exec=webgpu` `rvgpu-worker.js` timed out on `plasmashell` boot; site default `vrend` is used.)

### Partially Implemented
- **Guest UI toggle for networking**: Explicit opt-in is supported via `BootOptions`, URL query parameters (`?netRelay=...&allowLocalRelay=1`), and `localStorage` (`weblinux.enableNetworking`, `weblinux.netRelayUri`, `weblinux.allowLocalLoopback`), without adding an unauthenticated public relay server.

### Blocked
- **Mozilla Firefox browser suite**: `C:\Program Files\Mozilla Firefox\firefox.exe` is not installed on this Windows host; Chromium/Microsoft Edge was qualified.

### Not Attempted
- **Authenticated remote production `wss://` relay**: No hosted remote relay infrastructure exists in this workspace; guest networking remains safely disabled by default until an authenticated `wss://` relay is deployed.

### Remaining Risks
1. **Production hosting**: Deployment headers (`COOP`/`COEP`/`CORP`/`Accept-Ranges`) are configured in Vite dev middleware only; production hosts must apply the rules in `docs/phase30/DEPLOYMENT.md` and pass `scripts/verify-deployment-headers.mjs`.
2. **Relay authentication**: `scripts/guest-net-relay.js` is a localhost-only dev relay; public deployment requires an authenticated `wss://` relay with abuse/egress controls.
