# Phase 33 — openSUSE Tumbleweed Readiness Investigation

**Diagnostic Script:** [`tests/phase33/ubuntu-render-diagnostic.mjs`](../../tests/phase33/ubuntu-render-diagnostic.mjs) (`opensuse-tumbleweed-kde`)

## 1. Root Cause Reproduced
- In `diag-opensuse-tumbleweed-kde.json` (before fix), `waylandReady` was reached at `27,745 ms`, `plasmaShellReady` at `76,658 ms`, and `firstRenderedFrame` at `79,210 ms`, yet `panelReady` (`hasNativePanelLayer`) was delayed until **`210,611 ms`** (`jitStats`: `20,379` compiles, `17.63 s` compile time, `1,520` evictions) because per-compile `jit_module_push` broadcasts saturated the main thread (`longTasks` up to `601 ms`).

## 2. Resolution & Before/After Measurements
- Replaced unthrottled `jit_module_push` in [`linux.js`](../../apps/web/public/linux.js) with `250 ms` coalesced `jit_module_push_batch` (`size >= 4096`, excluding `kthread`s).
- **Diagnostic re-test:** Boot dropped from `210,929 ms` to **`152,489 ms`** (**-27.7%**, `-58.4 s`), with `p50: 16.66 ms`, `p95: 16.77 ms`, `58.89 FPS`, `1/236` dropped frames.
- **Full qualification (`six-distro-qualification.mjs`):** **PASS** (`183,563 ms`, `rw=true`, `webgpu/vrend`).
