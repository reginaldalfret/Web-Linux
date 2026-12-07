# Phase 34 — Wasm Toolchain Report

**Directory:** [`tools/wasm-linux-toolchain/`](../../tools/wasm-linux-toolchain/)
- [`toolchain-manifest.json`](../../tools/wasm-linux-toolchain/toolchain-manifest.json): Pins upstream reference SHAs and legacy kernel metadata.
- [`validate-toolchain.mjs`](../../tools/wasm-linux-toolchain/validate-toolchain.mjs): Probes host `clang`, `cmake`, `ninja`, `make`, `python`, `wsl`, `docker` and validates `vmlinux-wasm64_nommu.wasm`.
- [`build-wasm-linux.sh`](../../tools/wasm-linux-toolchain/build-wasm-linux.sh): Reproducible `musl` + `arch/wasm32` kernel build script.
- **Status (`BLOCKED` for upstream `brintos` build):** `brintos/hwjs-cc.git` and `brintos/llvm-project.git` returned `Repository not found`; local Windows host has `clang` (WinLibs mingw64), `cmake`, `ninja`, `python`, `wsl` (`Fedora-45`), `docker`, and lacks `make` and the custom `HwjsCoroutinize` LLVM fork.
