# Phase 34.7.1 — Retained Rust Components

## 1. Production Utility: `weblinux-verify`
- **Source:** `tools/rust-wasm32/workspace/crates/weblinux-verify/src/main.rs`
- **Installed Path (all 6 distros):** `/usr/bin/weblinux-verify` (`828,142` bytes on `wasm32-hwjs-linux-gnu`)
- **Justification:**
  1. Memory-safe pure-Rust SHA-256 implementation with bounds-checked slice operations (`[u8; 64]`, `[u32; 8]`), eliminating C buffer/pointer parsing risks on untrusted guest files.
  2. Zero external crate dependencies and zero runtime shared library dependencies.
  3. Provides combined SHA-256 digest + WebAssembly `\x00asm` magic verification (`WEBLINUX_VERIFY_OK path=... bytes=... wasm=... sha256=...`) verified across all 6 distros in Edge and Chrome.

## 2. Optional Build-Time Toolchain (`tools/rust-wasm32/`)
- `targets/wasm32-hwjs-linux-gnu.json` & `targets/wasm32-hwjs-linux-musl.json` (used to build `weblinux-verify` for glibc and musl distros)
- `bin/brint-rust-ld` & `build-all.sh` (default builds `weblinux-verify` only; `--with-tests` builds test/FFI/bench fixtures into separate `p347-staging-tests`)
- Source-only test/FFI/bench fixtures kept under `tools/rust-wasm32/workspace/crates/`, `c-bench/`, and `c-ffi/` without shipping binaries into production rootfs images.
