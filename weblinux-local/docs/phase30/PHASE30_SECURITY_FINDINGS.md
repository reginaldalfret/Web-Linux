# Phase 30 — Security Findings & Mitigations

1. **Implicit `127.0.0.1:8081` WebSocket Relay (Fixed in `183628b`)**:
   - *Finding*: `App.tsx` and `WasmLinuxAdapter.ts` previously defaulted to `enableNetworking: true` and `ws://127.0.0.1:8081`, probing visitors' local loopback ports on every boot and misreporting `networkConnected: true`.
   - *Mitigation*: Guest networking is disabled by default; `validateRelayConfig()` enforces `wss://` for remote relays, rejects embedded URL credentials, requires explicit `allowLocalLoopback` opt-in for loopback relays, and `networkConnected` tracks actual WebSocket state.
2. **OPFS Single-Map Overwrite Hazard (Fixed in `3861333`)**:
   - *Finding*: `disk-worker.js` wrote `place` to a single fixed offset in `map` during two-phase commit, risking silent acceptance of a partially overwritten block map after a crash during `map.write()`.
   - *Mitigation*: Dual-generation map slots (`HEADING + (generation % 2) * place.byteLength`) keep the prior clean generation's map intact during commit, and `selectCrashSafeRecovery()` rejects any disk whose clean slots fail CRC32.
3. **JIT Cache Index Bounds Validation (Fixed in `d2a2c7a`)**:
   - *Finding*: `jitcache.js` `restore()` validated header fields but did not validate per-slot `[offset, offset + length] <= used` bounds inside the restored index table.
   - *Mitigation*: `restore()` now validates every index entry's offset/length bounds and record count before returning a buffer.
4. **Missing Production Hosting Headers (Documented in `DEPLOYMENT.md`, Verifier in `088c22a`)**:
   - *Finding*: Only Vite dev middleware sets `COOP`/`COEP`/`CORP` headers; no production hosting config exists in the repo.
   - *Mitigation*: Added `scripts/verify-deployment-headers.mjs` and documented exact production header requirements.
