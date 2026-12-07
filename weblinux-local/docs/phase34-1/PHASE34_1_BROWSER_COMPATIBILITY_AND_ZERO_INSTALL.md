# Phase 34.1 — Browser Compatibility & Zero-Install Verification

- **Zero-Install Architecture:** End users require only a modern browser (`Edge`, `Chrome`, `Firefox`, `Safari` with COOP/COEP `crossOriginIsolated` headers for `SharedArrayBuffer`). No native Windows executable, WSL, QEMU, VM, or browser extension is required at runtime.
- **Microsoft Edge Verification:** Booted `vmlinux.wasm` + `busybox.wasm` over HTTP (`127.0.0.1`) with COOP `same-origin` and COEP `require-corp` in headless Microsoft Edge.
