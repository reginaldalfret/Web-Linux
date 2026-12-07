# Phase 34.1 — HardwareJS & WebLinux Runtime Integration

- **HardwareJS Build:** Built `brintos/hardwarejs` (`712bccafc9662ad058495900946b495c5b24dc84`) in WSL (`dist/hardware.js`: `4,677,945` bytes, SHA-256 `c5dc4808cd888f4dc4b1ef97e1beba6e881a4a2a4e35ba7c2a266b1767b572a8`, plus `dist/reference-provider.js` and `dist/server.js`).
- **WebLinux Runtime Integration:**
  - Added [WasmBootPreflight.ts](file:///E:/Web-Linux/weblinux-local/runtime/wasmLinux/WasmBootPreflight.ts) probing `shared-memory`, `bulk-memory`, and `simd128` (single-memory compatible, no multi-memory requirement).
  - Wired `preflight()` into [WasmLinuxMachine.ts](file:///E:/Web-Linux/weblinux-local/runtime/wasmLinux/WasmLinuxMachine.ts).
  - Updated [toolchain-manifest.json](file:///E:/Web-Linux/weblinux-local/tools/wasm-linux-toolchain/toolchain-manifest.json) and [build-wasm-linux.sh](file:///E:/Web-Linux/weblinux-local/tools/wasm-linux-toolchain/build-wasm-linux.sh).
