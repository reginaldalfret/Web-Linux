# Phase 34.2 — Runtime Compatibility Report

- **Browsers Verified:** Microsoft Edge (`msedge`) and Google Chrome (`chrome`) via Playwright against live Vite server (`http://127.0.0.1:3000/`).
- **Capabilities Verified:** `SharedArrayBuffer`, `crossOriginIsolated: true` (`COOP: same-origin`, `COEP: require-corp`), WebAssembly `shared-memory`, `bulk-memory`, and `simd128` via `WasmBootPreflight.ts`.
- **Resource Cleanup:** Stop Linux flushes OPFS, calls `host.teardown()`, and unmounts the same-origin `/wasm32-host.html` iframe (`iframeCountAfterStop: 0` across 10 consecutive Stop/Start cycles with `0` errors).
