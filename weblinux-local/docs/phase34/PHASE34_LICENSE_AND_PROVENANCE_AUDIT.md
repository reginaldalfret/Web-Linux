# Phase 34 — License & Provenance Audit

| Component | Source / URL | Commit / Version | License | Status |
|---|---|---|---|---|
| **WebLinux `runtime/wasmLinux/` & `tools/wasm-linux-toolchain/`** | Local WebLinux repository | `phase-34-wasm-native-linux` | Repository license (MIT/GPL-compatible) | Authored natively |
| **Existing `vmlinux-wasm64_nommu.wasm`** | `apps/web/public/runtime/` | Linux `7.0.0+` (`clang 18.1.2`) | GPL-2.0 | Verified binary in repo |
| **Unkernel (`pithings/unkernel`)** | `https://github.com/pithings/unkernel.git` | `c035669cf3d5b7dc912de8682f9c569823006862` | GPL-2.0 (kernel) / MIT (SDK) | Accessible reference only (no code copied) |
| **brintOS (`hwjs-cc`, `llvm-project`)** | `https://github.com/brintos/{hwjs-cc,llvm-project}.git` | — | MIT/LGPL/GPL/Apache-2.0 | **Unavailable** (`Repository not found`) |

Zero third-party unlicensed or unverified files were copied into the repository.
