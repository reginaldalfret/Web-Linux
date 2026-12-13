# Storage Performance Benchmarks

Source: `docs/phase34-8-2/results/persistence-e2e.json` (`next start -p 3104`).

## Six-Distribution Startup (Write Session vs. Reload with OPFS Recovery)

| Distribution | Edge Write-Boot | Edge Reload-Boot | Chrome Write-Boot | Chrome Reload-Boot |
|---|---:|---:|---:|---:|
| `debian-wasm32` | 3,834 ms | 2,242 ms | 3,025 ms | 2,225 ms |
| `ubuntu-wasm32` | 2,336 ms | 2,335 ms | 2,510 ms | 2,167 ms |
| `arch-wasm32` | 2,373 ms | 2,372 ms | 2,458 ms | 2,330 ms |
| `fedora-wasm32` | 2,473 ms | 2,389 ms | 2,290 ms | 2,290 ms |
| `opensuse-wasm32` | 2,399 ms | 2,557 ms | 2,259 ms | 2,514 ms |
| `alpine-wasm32` | 2,274 ms | 2,405 ms | 2,285 ms | 2,106 ms |

Loading and overlaying OPFS A/B state via `guest-storage-worker.js` adds negligible overhead (~0–150 ms) and warm reload boots complete in ~2.1–2.5 s across all 6 distributions.
