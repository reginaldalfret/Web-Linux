# Phase 32 — Baseline Benchmarks Report

**Commit:** `92e3a52863ad448aa3d32eff67b0a86c83220889`  
**Browser:** Microsoft Edge (Chromium) on Windows 11 (`1600x906`)  
**Benchmark Script:** [`tests/phase32/benchmarks/phase32-benchmark-suite.mjs`](../../tests/phase32/benchmarks/phase32-benchmark-suite.mjs)  
**Raw Results:** `D:\weblinux-disks\phase32-native-execution\baseline-warm.json`

---

## 1. Startup & Runtime Baseline (Debian KDE, Warm Cache)

| Metric | Baseline Value |
|---|---|
| Page Load (`pageLoadMs`) | `1,040 ms` |
| Kernel Compile (`kernelCompileMs`) | `34 ms` |
| JIT Cache Open (`jitCacheOpenMs`) | `216 ms` |
| Shell Ready (`shellReadyMs`) | `3,625 ms` |
| Wayland Active (`waylandActiveMs`) | `27,544 ms` |
| First Rendered Frame (`firstRenderedFrameMs`) | `58,766 ms` |
| Desktop Usable (`desktopUsableMs`) | `59,134 ms` |
| Clean Shutdown (`shutdownMs`) | `5,554 ms` |
| Used / Total JS Heap | `37.19 MB` / `42.53 MB` |

---

## 2. Guest Workload Baseline (`intLoop`, 5 Trials + 1 Warmup)

- **`intLoop` (`i=0; s=0; while [ $i -lt 3000 ] ...`):**
  - Samples (ms): `[988, 351, 368, 437, 499]`
  - `min`: `351 ms` | `p50`: `437 ms` | `p90`: `988 ms` | `p95`: `988 ms` | `max`: `988 ms` | `mean`: `528.60 ms` | `stddev`: `235.65 ms`

*(Note: Piped `dd | sha256sum`, `dd | gzip`, `find`, `awk | grep`, and `seq | sort` via interactive TTY `runCommand` hit the `25,000 ms` TTY sentinel timeout in the baseline harness; we will add a deterministic single-script guest microbenchmark runner for clean non-TTY timing of CPU/syscall/IO loops in the comparison suite.)*
