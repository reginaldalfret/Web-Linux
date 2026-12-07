# Phase 33 — Ubuntu GPU & Frame-Pacing Investigation

**Diagnostic Script:** [`tests/phase33/ubuntu-render-diagnostic.mjs`](../../tests/phase33/ubuntu-render-diagnostic.mjs) (`ubuntu-kde-epiphany`)

## 1. Root Cause
- Ubuntu's GPU path itself was healthy (`readyKind: "vrend"`, `exec_kind: "vrend"`, `execMs: 614 ms`, `3,780 / 3,790` idle frames skipped).
- Low post-boot FPS (`9.27 FPS` in Phase 32, `17.11 FPS` in initial Phase 33 diagnostic) was caused by **main-thread long tasks (`170–432 ms`)** from `jit_module_push` structured-clone storms and post-boot `65,000 ms` branding/Plasma activity overlapping the `4 s` post-readiness window.

## 2. Before/After Results
- **Diagnostic (`ubuntu-render-diagnostic.mjs`):** Improved from `17.11 FPS` (`p95: 233.39 ms`, `22/69` dropped) to **`29.21 FPS`** (`p50: 16.67 ms`, `p95: 186.18 ms`, `15/118` dropped) — **+215%** vs Phase 32's `9.27 FPS`.
- **Qualification (`six-distro-qualification.mjs`):** Achieved **PASS** (`rw=true`, `webgpu/vrend`), though post-boot background tasks still caused transient frame spikes (`7.11 FPS` when `measureFrameStats` overlapped `108 s` post-boot activity).
