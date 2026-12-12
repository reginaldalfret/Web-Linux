# Phase 34.7.1 — Rust Performance Evidence (Reproduced)

Reproduced inside **Debian GNU/Linux 13 (trixie) wasm32** on Microsoft Edge after 1 warm-up iteration and 5 measured iterations per binary (`chk=6737/21404.08/30584/65536` identical across C and Rust).

## 1. Binary Sizes
- `/usr/bin/weblinux-c-bench`: **11,762 bytes** (`11.5 KiB`)
- `/usr/bin/weblinux-rust-bench`: **867,275 bytes** (`847 KiB`, 73.7x larger due to `std` static linking + `HwjsCoroutinize`)
- `/usr/bin/weblinux-verify`: **828,142 bytes** (`809 KiB`)

## 2. Measured Latency (5 Iterations Post-Warmup)

| Workload | C (`weblinux-c-bench`) samples (µs) | C p50 / p95 (µs) | Rust (`weblinux-rust-bench`) samples (µs) | Rust p50 / p95 (µs) | Observation |
|---|---:|---:|---:|---:|---|
| Integer (500k iters) | `99, 90, 110, 91, 95` | **95 / 110** | `495, 485, 489, 474, 544` | **489 / 544** | C 5.1x faster |
| Float (200k iters) | `405, 395, 385, 416, 401` | **401 / 416** | `420, 424, 420, 435, 474` | **424 / 474** | Comparable (C slightly faster) |
| Alloc/memcpy (200x4 KiB) | `176, 115, 166, 149, 121` | **149 / 176** | `59, 55, 54, 65, 55` | **55 / 65** | Rust `dlmalloc` vs glibc `malloc` |
| Filesystem (64 KiB `/tmp`) | `434, 320, 290, 330, 470` | **330 / 470** | `215, 310, 209, 254, 219` | **219 / 310** | Unbuffered `fs::write` vs stdio |

## 3. Conclusion
These microbenchmarks do not support replacing existing C/C++ Linux utilities with Rust for performance. Only `weblinux-verify` is retained in production rootfs images, justified by memory-safe SHA-256 parsing rather than synthetic speedups.
