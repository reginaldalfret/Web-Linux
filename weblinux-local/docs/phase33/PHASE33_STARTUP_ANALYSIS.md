# Phase 33 — Fedora & Alpine Startup Analysis

## 1. Phase Breakdown (`phaseDurationsMs`)
- **Kernel & Initramfs (`assetsDownloadMs` + `kernelAndRootfsMs`):** `~3.0–3.4 s` across all distros (`fedora`: `3,391 ms`, `alpine`: `3,207 ms`).
- **Distro & Wayland (`distroAndWaylandMs`):** `18.35 s` (`fedora`), `16.25 s` (`alpine`).
- **Qt 6 / QML / Plasma (`plasmaAndQmlMs`):** Dominated total boot (`169.8 s` on Fedora, `139.4 s` on Alpine in Phase 32), driven by `16,009–18,265` JIT block compiles (`12.3–12.7 s` synchronous Wasm compile time) plus main-thread `postMessage` overhead.

## 2. Phase 33 Improvements
- **Fedora (`fedora-kde`):** Boot improved from `191,529 ms` (Phase 32) to **`124,652 ms`** (**-34.9%**, `-66.9 s`), achieving **PASS** (`34.63 FPS`, `p50: 16.67 ms`, `rw=true`, `webgpu/vrend`).
- **Alpine (`alpine-kde`):** Achieved **PASS** (`158,555 ms`, `29.38 FPS`, `p50: 16.67 ms`, `rw=true`, `webgpu/vrend`).
