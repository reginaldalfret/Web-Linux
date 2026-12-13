# Phase 33.1 — Frame Pacing Analysis

**Module:** [`runtime/performance/FramePacingProfiler.ts`](../../runtime/performance/FramePacingProfiler.ts)

## 1. Why Phase 33 FPS Varied Across Runs
- `six-distro-qualification.mjs` measures `requestAnimationFrame` intervals for `4 s` **immediately after `panelReady`**. On `ubuntu-kde-epiphany` (`80.5 s` boot), post-boot KDE/branding/D-Bus initialization overlaps that window, producing `p50: 33.29 ms`, `p95: 250.04 ms`, `13.77 FPS`, whereas `ubuntu-render-diagnostic.mjs` (once settled) measured `p50: 16.67 ms`, `29.21 FPS`.
- All 6 distributions run on `webgpu` + `vrend` (`ANGLE NVIDIA GeForce RTX 2050 Direct3D11`).

## 2. Phase 33.1 Standardized Measurements (`1600x906`)
- `debian-firefox`: `p50: 16.67 ms`, `p95: 83.32 ms`, `40.09 FPS`
- `ubuntu-kde-epiphany`: `p50: 33.29 ms`, `p95: 250.04 ms`, `13.77 FPS`
- `arch-kde`: `p50: 16.67 ms`, `p95: 133.26 ms`, `28.03 FPS`
- `opensuse-tumbleweed-kde`: `p50: 16.68 ms`, `p95: 183.28 ms`, `29.88 FPS`
- `fedora-kde`: `p50: 16.67 ms`, `p95: 50.02 ms`, `39.52 FPS`
- `alpine-kde`: `p50: 16.67 ms`, `p95: 16.78 ms`, `44.38 FPS`
