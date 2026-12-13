# Phase 34.5 Performance Report

Formula: `((Uncached - Cached) / Uncached) * 100`

| Config | Description | Cold (ms) | Median (ms) | p95 (ms) | Min (ms) | Max (ms) | Median Gain vs A |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| A | Native browser only (no-store, RAM off, OPFS off) | 3154 | 2936 | 3558 | 2498 | 3558 | 0.0% |
| B | Browser HTTP/SW cache (force-cache, RAM off, OPFS off) | 2564 | 2483 | 2564 | 2367 | 2564 | +15.4% |
| C | Browser + OPFS cache (RAM off, OPFS on) | 2441 | 2083 | 2441 | 1982 | 2441 | +29.1% |
| D | Browser + RAM cache (RAM 256MB, OPFS off) | 2182 | 1221 | 2182 | 1100 | 2182 | +58.4% |
| E | Full Adaptive Cache (RAM 256MB + OPFS on) | 2008 | 1236 | 2008 | 1117 | 2008 | +57.9% |

## Six-Distribution Sequential Cold-to-Warm Reuse
- **Edge**: debian-wasm32: 3469 ms | ubuntu-wasm32: 2041 ms | arch-wasm32: 1753 ms | fedora-wasm32: 1840 ms | opensuse-wasm32: 1756 ms | alpine-wasm32: 1307 ms
- **Chrome**: debian-wasm32: 3221 ms | ubuntu-wasm32: 1715 ms | arch-wasm32: 1774 ms | fedora-wasm32: 1696 ms | opensuse-wasm32: 1651 ms | alpine-wasm32: 1132 ms

