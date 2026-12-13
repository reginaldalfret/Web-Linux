# Cross-Origin Isolation and WebAssembly Report

Source: `apps/web/next.config.ts` and `docs/phase34-8-1/results/routes-visual-security.json`.

- **Response Headers:** `Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: cross-origin` applied globally in `next.config.ts` and `/disk/[...path]/route.ts`.
- **Browser Isolation & SharedArrayBuffer:** Verified in both **Microsoft Edge** and **Google Chrome**:
  - `window.crossOriginIsolated === true`
  - `typeof SharedArrayBuffer === "function"`
- **WebAssembly Serving:** `HEAD /runtime/vmlinux-wasm64_nommu.wasm` returned HTTP `200` with `Content-Type: application/wasm`, and Linux 6.12 `wasm32` kernel instantiation succeeded across all 6 distributions in both Edge and Chrome.
