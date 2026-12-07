# Phase 33 — GPU & Frame-Pacing Report

- Preserved Phase 30's `webgpu` + `vrend` (`ANGLE NVIDIA GeForce RTX 2050 Direct3D11`) path across all 6 distributions.
- **Measured Frame Pacing (`six-distro-qualification.mjs` & `ubuntu-render-diagnostic.mjs`, `1600x906`):**
  - `debian-firefox`: `16.67 ms` P50, `16.94 ms` P95, `56.50 FPS`
  - `opensuse-tumbleweed-kde`: `16.66 ms` P50, `16.77 ms` P95, `58.89 FPS` (diag) / `33.31 ms` P50, `12.65 FPS` (qual)
  - `fedora-kde`: `16.67 ms` P50, `133.38 ms` P95, `34.63 FPS`
  - `alpine-kde`: `16.67 ms` P50, `150.01 ms` P95, `29.38 FPS`
  - `arch-kde`: `16.67 ms` P50, `26.75 FPS`
  - `ubuntu-kde-epiphany`: `16.67 ms` P50, `186.18 ms` P95, `29.21 FPS` (diag) / `99.94 ms` P50, `7.11 FPS` (qual during post-boot tasks)
