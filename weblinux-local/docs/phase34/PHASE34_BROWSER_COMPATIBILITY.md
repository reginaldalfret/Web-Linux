# Phase 34 — Browser Compatibility Report

- **Capability Matrix (`WasmLinuxMachine.probeCapabilities()` -> `probeRuntimeCapabilities()`):**
  - Checks `webAssembly`, `wasm64Memory64`, `sharedArrayBuffer`, `crossOriginIsolated`, `webGL2`, `webGPU`, `opfs`, `hardwareConcurrency`, `storageQuota` (`Phase 34.5`).
- **Zero-Install & Offline:** Preserved Phase 31 PWA (`sw.js`, `manifest.webmanifest`, COOP/COEP) and existing 6-distro RISC-V compatibility.
