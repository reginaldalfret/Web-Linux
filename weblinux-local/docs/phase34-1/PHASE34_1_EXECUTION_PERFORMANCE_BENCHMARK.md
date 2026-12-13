# Phase 34.1 — Execution Performance Benchmark

## Observed Measurements
- **Microsoft Edge Kernel Boot (`idle` -> `kernel running: true`):** `1,161.2 ms` (`states`: `idle` at `577.96 ms`, `post` at `986.19 ms`, `kernel` at `1,161.24 ms`).
- **Node/V8 End-to-End Boot + Commands + Shutdown:** `4.060 s` wall time (`2.962 s` user, `0.865 s` sys; `/proc/uptime` `1.90 8.99`).
- **Kernel Size vs Legacy `wasm64_nommu`:** `vmlinux.wasm` (`45,811,002` bytes, `14` imports, `160` exports) vs `vmlinux-wasm64_nommu.wasm` (`7,380,050` bytes, `20` imports, `10,994` exports).
