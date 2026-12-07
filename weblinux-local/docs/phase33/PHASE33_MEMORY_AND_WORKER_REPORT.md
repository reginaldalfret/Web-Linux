# Phase 33 — Memory & Worker Optimization Report

- **Coalesced Worker Broadcasts (`linux.js`):** Reduced main-thread `WebAssembly.Module` structured-clone `postMessage` volume by coalescing `jit_module_push_batch` every `250 ms` (cap `64` items, `size >= 4096`) and skipping `kthread` workers for both `jit_module_push_batch` and `dl_load_push`.
- **Bounded GC-Nudge & Worker Limits:** Preserved `16 MiB` transient GC-nudge cap (`linux-worker.js`), `SPARE_RUNNERS` (`3`/`6`), `4 GiB` `WebAssembly.Memory` cap, and `2–4` CPU worker pool cap (`WasmLinuxAdapter.ts`).
