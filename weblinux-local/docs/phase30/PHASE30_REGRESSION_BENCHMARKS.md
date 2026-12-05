# Phase 30 — Regression Benchmarks (`phase-30-runtime-hardening`)

Measured sequentially in Microsoft Edge at `1600x906` (`gpu=vrend`, `backend=webgpu`, default offline networking) using `phase30-benchmark.js` after all Phase 1–5 hardening commits:

| Distribution | Total Boot (ms) | Shell Ready (ms) | Plasma+QML (ms) | First Frame (ms) | Frame p50 / p95 (ms) | Dropped | Measured FPS | JIT Evicted | JIT Kept (KiB) | Idle CPU | JS Heap (MB) |
|---|---:|---:|---:|---:|---|---:|---:|---:|---:|---:|---:|
| `debian-firefox` | 60,176 | 2,578 | 33,350 | 33,342 | 16.67 / 16.74 | 0 | 60.00 | 0 | 59,524 | 2.11% | 33.06 |
| `ubuntu-kde-epiphany` | 64,851 | 1,801 | 51,298 | 41,024 | 16.67 / 16.77 | 2 | 59.01 | 0 | 364,374 | 11.54% | 33.57 |
| `arch-kde` | 78,500 | 1,976 | 64,240 | 28,395 | 16.66 / 16.77 | 1 | 59.75 | 0 | 373,463 | 1.03% | 34.35 |
| `opensuse-tumbleweed-kde` | 89,306 | 1,817 | 71,937 | 23,177 | 16.67 / 16.76 | 1 | 56.75 | 0 | 389,345 | 10.74% | 33.87 |
| `fedora-kde` | 63,527 | 1,831 | 48,920 | 33,432 | 16.67 / 16.75 | 1 | 59.25 | 0 | 331,692 | 19.83% | 32.42 |
| `alpine-kde` | 65,693 | 1,707 | 51,405 | 25,703 | 16.67 / 16.74 | 1 | 58.25 | 0 | 318,173 | 20.15% | 32.81 |

## Baseline Comparison Notes
- **Phase 29/29.1 preservation**: `jitEvict = 0` maintained across all 6 distributions; `debian` (`60.2s`), `ubuntu` (`64.9s`), `fedora` (`63.5s`), `alpine` (`65.7s`), and `opensuse` (`89.3s` vs `132.8s` Phase 29 baseline) remain healthy with `p50 = 16.66–16.67 ms`.
- **Phase 28C Native Dual-GPU D3D12**: `dual-gpu-d3d12.exe` verified (`2477.27 MPix/s`, `1.065x` speedup vs RTX 2050 alone).
