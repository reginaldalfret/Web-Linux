# Phase 32 — GPU & Compositor Performance Report

**Branch:** `phase-32-native-execution`  
**Audited Components:** [`apps/web/public/display.js`](../../apps/web/public/display.js), [`apps/web/public/gpu-exec.js`](../../apps/web/public/gpu-exec.js), [`apps/web/public/rvgpu-worker.js`](../../apps/web/public/rvgpu-worker.js)

## 1. Qualified Rendering Path Preserved

- Preserved Phase 30's `webgpu` + `vrend` (`ANGLE NVIDIA GeForce RTX 2050 Direct3D11`) execution path and `display.js` dirty-scene/damage-rect skipping (`60,095 / 60,118` frames skipped cleanly when idle in `baseline-warm.json`, `99.96%` skip rate).
- No experimental dual-GPU forcing or CPU-to-GPU RISC-V instruction decoding was introduced.

## 2. Measured Phase 32 Frame Metrics (Microsoft Edge, `1600x906`)

| Distribution | Backend / Exec | P50 Frame Time | P95 Frame Time | Measured FPS | vs Phase 31 P50 / FPS |
|---|---|---|---|---|---|
| `debian-firefox` | `webgpu` / `vrend` | `16.67 ms` | `16.72 ms` | `53.00` | `16.67 ms` / `54.80` |
| `ubuntu-kde-epiphany` | `webgpu` / `vrend` | `66.63 ms` | `366.76 ms` | `9.27` | `16.77 ms` / `9.38` |
| `arch-kde` | `webgpu` / `vrend` | `16.67 ms` | `16.74 ms` | `60.01` | `16.66 ms` / `32.97` (**+82.0% FPS**) |
| `fedora-kde` | `webgpu` / `vrend` | `16.67 ms` | `42.65 ms` | `42.63` | `16.67 ms` / `32.73` (**+30.2% FPS**) |
| `alpine-kde` | `webgpu` / `vrend` | `16.66 ms` | `16.91 ms` | `32.56` | `49.89 ms` / `8.29` (**-66.6% P50, +292.8% FPS**) |
