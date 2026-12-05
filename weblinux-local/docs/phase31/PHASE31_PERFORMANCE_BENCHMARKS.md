# Phase 31 — Performance Benchmarks

## 1. App Shell & Precache Load Latency (Microsoft Edge)

Measured in [`tests/phase31/pwa-e2e.mjs`](../../tests/phase31/pwa-e2e.mjs) on `http://localhost:3000/`:

| Metric | Measured Latency | Notes |
|---|---|---|
| Cold Page Load (`coldPageLoadMs`) | `1,032 ms` | Initial clean profile visit |
| Warm SW Page Load (`warmPageLoadMs`) | `394 ms` | `-61.8%` vs cold load; served under active SW control |
| Offline Reload (`offlineReloadMs`) | `274 ms` | `browser.setOffline(true)` with `crossOriginIsolated: true` |

## 2. Debian Live Boot & Runtime Metrics (Warm SW)

From `D:\weblinux-disks\phase31-pwa\PHASE31-E2E-RESULTS.json` (`debian-firefox`, `1600x906`):
- **Debian Boot Time (`bootMs`):** `56,112 ms` (`firstRenderedFrameMs`: `55,835 ms`)
- **Clean Shutdown (`shutdownMs`):** `2,046 ms`
- **Display & GPU Backend:** `webgpu` + `vrend` (`ANGLE (NVIDIA, NVIDIA GeForce RTX 2050 (0x000025AD) Direct3D11 vs_5_0 ps_5_0, D3D11)`)
- **JIT Cache:** `program_hits: 337`, `hits: 972`, `compiles: 1939`, `evicted: 0`, `kept_kib: 53,117`
