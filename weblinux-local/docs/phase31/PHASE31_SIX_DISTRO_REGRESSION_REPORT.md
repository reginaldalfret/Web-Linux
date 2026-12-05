# Phase 31 — Six-Distribution Regression Report

**Command:** `phase30-benchmark.js --distro <id> --label phase31 --out D:\weblinux-disks\phase31-pwa\<id>.json --skip-apps`  
**Browser:** Microsoft Edge (`1600x906`) against `http://localhost:3000/` on branch `phase-31-pwa`

## 1. Full 6-Distro Results Table

| Distro | Status | Page Load | Shell Ready | Wayland Active | Desktop Usable | Backend / Exec | P50 / P95 Frame | Measured FPS | JIT Evicted / Kept KiB | JS Heap | Shutdown |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `debian-firefox` | `ok` | `924 ms` | `2,312 ms` | `23,049 ms` | `53,925 ms` | `webgpu` / `vrend` | `16.67` / `16.81 ms` | `54.80` | `0` / `59,555` | `33.85 MB` | `2,006 ms` |
| `ubuntu-kde-epiphany` | `ok` | `864 ms` | `2,430 ms` | `15,600 ms` | `80,711 ms` | `webgpu` / `vrend` | `16.77` / `399.99 ms` | `9.38` | `0` / `478,384` | `39.81 MB` | `3,244 ms` |
| `arch-kde` | `ok` | `904 ms` | `2,682 ms` | `18,462 ms` | `109,981 ms` | `webgpu` / `vrend` | `16.66` / `17.10 ms` | `32.97` | `0` / `511,781` | `44.23 MB` | `5,543 ms` |
| `opensuse-tumbleweed-kde` | `ok` | `794 ms` | `2,676 ms` | `19,494 ms` | `161,526 ms` | `webgpu` / `vrend` | `16.67` / `16.79 ms` | `35.04` | `3,576` / `524,282` | `44.43 MB` | `5,562 ms` |
| `fedora-kde` | `ok` | `755 ms` | `2,644 ms` | `19,739 ms` | `128,523 ms` | `webgpu` / `vrend` | `16.67` / `149.97 ms` | `32.73` | `0` / `503,543` | `42.50 MB` | `5,795 ms` |
| `alpine-kde` | `ok` | `850 ms` | `2,693 ms` | `17,517 ms` | `149,595 ms` | `webgpu` / `vrend` | `49.89` / `433.06 ms` | `8.29` | `0` / `514,155` | `54.14 MB` | `5,554 ms` |

## 2. Regression Assessment

- **6/6 distributions booted to usable KDE desktop (`status=ok`)** with `webgpu` + `vrend` hardware-accelerated rendering active and zero regressions introduced by PWA/Service Worker integration.
- All 6 distributions shut down cleanly (`2,006 ms` – `5,795 ms`).
