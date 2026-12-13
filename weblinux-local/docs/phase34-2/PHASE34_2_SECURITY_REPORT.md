# Phase 34.2 — Security Report

- **Zero-Install Local Execution:** All kernel and BusyBox execution runs locally in browser Workers (`crossOriginIsolated: true`). No remote guest server, no native helper, no WSL/QEMU dependency.
- **Artifact Verification:** `vmlinux.wasm` and `busybox.wasm` are verified via SHA-256 checksums (`WasmKernelLoader.loadAndVerify` + `ExecutionRouter.route`) and `WebAssembly.validate()` prior to runtime initialization.
- **Network Policy:** `withheld` network capability (`Networking disabled by default`) passed to `hardwarejs`, preserving existing Phase 30 opt-in relay boundaries.
- **COOP/COEP Preserved:** `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` enforced in `vite.config.ts`.
