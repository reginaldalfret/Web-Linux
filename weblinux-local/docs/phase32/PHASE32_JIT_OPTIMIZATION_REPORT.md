# Phase 32 — JIT Optimization Report

**Branch:** `phase-32-native-execution`  
**Modified Files:** [`apps/web/public/linux.js`](../../apps/web/public/linux.js), [`apps/web/public/linux-worker.js`](../../apps/web/public/linux-worker.js), [`apps/web/public/jitcache.js`](../../apps/web/public/jitcache.js)

## 1. Implemented Optimizations

1. **Cross-Worker Live Module Broadcast (`linux.js` & `linux-worker.js`):**
   - Previously, `jit_modules` and `dl_modules` were cloned to workers only at `init`/`assign`, leaving long-lived workers unaware of newly compiled modules.
   - `linux.js` now broadcasts `{ method: "jit_module_push", key, module }` and `{ method: "dl_load_push", key, module }` to all other live task workers; `linux-worker.js` inserts them directly into `jit_shared` / `dl_shared`.
2. **Bounded GC-Nudge & Direct SAB Slice (`linux-worker.js`):**
   - Replaced `new Uint8Array(memory.buffer).slice(...)` with `new Uint8Array(memory.buffer, start, Number(len)).slice()`.
   - Raised `jit_account()` GC-nudge threshold from `16,384` KiB to `32,768` KiB and reduced the transient allocation from `64 MiB` to `16 MiB` to prevent multi-worker memory spikes.
3. **Word-Wise `changed_blocks()` Diffing (`jitcache.js`):**
   - Replaced byte-by-byte `Uint8Array` comparison with aligned `Uint32Array` 4-byte word comparison (~4× fewer iterations) across the `2 MiB+` index during periodic OPFS persistence.

## 2. Verification

- Syntax checks (`node --check`) and `Phase 32.5` unit tests passed.
- No duplicate persistent JIT cache was introduced; existing `"RJC1"` format, `rv.sha256` gating, and LRU eviction remain intact.
