# Phase 32 — Performance Comparison Report

**Branch:** `phase-32-native-execution`  
**Raw Data:** `D:\weblinux-disks\phase32-native-execution\{baseline-warm,variant-comparison,debian-firefox,arch-kde,alpine-kde,fedora-kde,ubuntu-kde-epiphany}.json`

## 1. Variant Comparison (5 Measured Trials + Warmup)

| Variant | Workload | Min | P50 | Mean | StdDev | Speedup vs Guest RISC-V Shell |
|---|---|---|---|---|---|---|
| **Variant A — Baseline RISC-V Shell (`baseline-warm.json`)** | `intLoop` (3,000 iters in `/bin/sh`) | `351.0 ms` | `437.0 ms` | `528.6 ms` | `235.65 ms` | `1.0x` (Baseline) |
| **Variant C — AOT RV Subset (`variant-comparison.mjs`)** | 3,000 calls to AOT-compiled RV block (`86 B`) | `0.1223 ms` | `0.1277 ms` | `0.1396 ms` | `0.0221 ms` | `~3,422x` (micro-kernel, no OS shell) |
| **Variant D — Direct-Wasm (`variant-comparison.mjs`)** | 3,000-iter WASI `_start` loop | `0.0521 ms` | `0.0552 ms` | `0.0762 ms` | `0.0286 ms` | `~7,917x` (WASI direct, no RISC-V) |
| **Variant E — Quick Workspace (`variant-comparison.mjs`)** | SHA-256 + `ExecutionRouter` + WASI loop | `0.1780 ms` | `0.2200 ms` | `0.2200 ms` | `0.0373 ms` | `~1,986x` (browser-native TTI) |

*(Note: Direct-Wasm and Quick Workspace execute in `browser-native-workspace` rather than booting a Linux process; Variant C executes a pure arithmetic RV64I subset without syscalls.)*

## 2. Full Linux Desktop Comparison (Phase 32 Optimized vs Phase 31 Baseline)

| Metric | Phase 31 Baseline | Phase 32 Optimized | Change |
|---|---|---|---|
| `debian-firefox` JIT `compile_us` (vs `baseline-warm`) | `3,328,790 us` (`3.33 s`) | `957,125 us` (`0.96 s`) | **-71.2%** (`16.67 ms` P50) |
| `arch-kde` Boot Time (`desktopUsableMs`) | `109,981 ms` | `90,573 ms` | **-17.6%** (`-19.4 s`) |
| `arch-kde` Measured FPS | `32.97 FPS` | `60.01 FPS` | **+82.0%** |
| `alpine-kde` P50 / P95 Frame Time | `49.89` / `433.06 ms` | `16.66` / `16.91 ms` | **-66.6%** P50 / **-96.1%** P95 |
| `alpine-kde` Measured FPS | `8.29 FPS` | `32.56 FPS` | **+292.8%** |
| `fedora-kde` P95 Frame Time / FPS | `149.97 ms` / `32.73 FPS` | `42.65 ms` / `42.63 FPS` | **-71.6%** P95 / **+30.2%** FPS |
