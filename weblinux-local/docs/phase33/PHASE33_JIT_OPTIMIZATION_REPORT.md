# Phase 33 — JIT Optimization Report

**Modified Files:** [`apps/web/public/linux.js`](../../apps/web/public/linux.js), [`apps/web/public/linux-worker.js`](../../apps/web/public/linux-worker.js)

- **Problem Found:** Phase 32's immediate per-compile `jit_module_push` broadcast caused `O(compiles × workers)` structured clones on the main thread (up to `601 ms` long tasks on openSUSE and `432 ms` on Ubuntu).
- **Fix Implemented:**
  - `queue_jit_push()` in `linux.js` coalesces non-trivial JIT modules (`size >= 4096`) into a single `jit_module_push_batch` message per non-`kthread` userspace worker every `250 ms` (capped at `64` items).
  - `dl_load_push` also skips `kthread` workers (`!t.is_kthread`).
  - `linux-worker.js` handles `jit_module_push_batch` alongside `jit_module_push`.
- **Measured Impact:** openSUSE boot dropped `-27.7%` (`210.9 s -> 152.5 s` in diagnostic, `PASS` in `183.6 s`), Fedora dropped `-34.9%` (`191.5 s -> 124.7 s`), Ubuntu diagnostic FPS rose `+70.7%` (`17.11 -> 29.21 FPS`).
