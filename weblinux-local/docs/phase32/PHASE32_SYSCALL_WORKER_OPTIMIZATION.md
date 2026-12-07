# Phase 32 — Syscall & Worker Optimization Report

**Branch:** `phase-32-native-execution`  
**Audited & Modified Files:** [`apps/web/public/linux.js`](../../apps/web/public/linux.js), [`apps/web/public/linux-worker.js`](../../apps/web/public/linux-worker.js)

## 1. Existing Fast Paths Preserved

- **Direct Wasm-to-Wasm Syscalls:** User Wasm modules bind `__wasm_syscall_0..6` directly to `vmlinux_instance.exports.wasm_syscall_0..6` (`linux-worker.js:1364-1370`), incurring **zero JS boundary crossings** on normal Linux syscalls.
- **Direct Worker-to-Worker Task Switching:** `wasm_serialize_tasks()` uses shared-memory `Atomics.store` / `Atomics.notify` / `Atomics.wait` directly between task workers (`linux-worker.js:472-557`), bypassing the main thread.
- **Pre-instantiated Spare Worker Pool:** `SPARE_RUNNERS` (`3` on `<=8 GiB` hosts, `6` on `>8 GiB` hosts) keeps `vmlinux` pre-instantiated for `fork`/`clone`.

## 2. Phase 32 Worker Improvements

- **Live `jit_module_push` / `dl_load_push` Synchronization:** Eliminated redundant synchronous `WebAssembly.Module` compilations across active worker threads without adding extra `Atomics.wait` locks.
- **Reduced Worker GC-Nudge Memory Pressure:** Reduced per-worker transient GC-nudge buffer from `64 MiB` to `16 MiB` at a `32 MiB` release threshold.
- **Telemetry Visibility:** `ExecutionProfiler.snapshot()` aggregates `workerCount`, `switches_all()`, and `dlLoadedCount` cleanly without hot-loop overhead.
