# Performance Requalification Report

Source: `docs/phase34-8-1/results/six-distros-and-perf.json` (10 trials per browser on `next start -p 3103`).

## 1. Initial Load & First Contentful Paint (10 Trials)

| Browser | Metric | Min | Median | p95 | Max | Stddev |
|---|---|---:|---:|---:|---:|---:|
| Microsoft Edge | `initialLoadMs` | 370 ms | **418 ms** | 452 ms | 452 ms | 24.65 ms |
| Microsoft Edge | `fcpMs` (9 samples) | 341 ms | **355 ms** | 363 ms | 363 ms | 6.53 ms |
| Google Chrome | `initialLoadMs` | 390 ms | **402 ms** | 960 ms | 960 ms | 166.91 ms |
| Google Chrome | `fcpMs` (10 samples) | 334 ms | **353 ms** | 364 ms | 364 ms | 9.11 ms |

## 2. Six-Distribution Shell-Ready Timings
- **Edge:** Debian `3,442 ms`, Ubuntu `2,739 ms`, Arch `2,217 ms`, openSUSE `2,319 ms`, Fedora `2,265 ms`, Alpine `2,114 ms`.
- **Chrome:** Debian `3,102 ms`, Ubuntu `1,998 ms`, Arch `2,035 ms`, openSUSE `2,220 ms`, Fedora `2,099 ms`, Alpine `1,984 ms`.
