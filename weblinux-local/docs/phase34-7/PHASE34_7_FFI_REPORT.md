# Bidirectional C & Rust FFI Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- **Rust -> C (dynamic `.so` on glibc):** `weblinux-rust-std-test --dlopen` loads `/usr/lib/libweblinux_c.so` and calls `weblinux_c_add(19, 23) == 42`.
- **C -> Rust (staticlib bitcode on glibc & musl):** `weblinux-c-calls-rust` links `libweblinux_rust_lib.a` bitcode and calls `weblinux_rust_mul(6, 7) == 42` and `weblinux_rust_checksum("weblinux", 8) == 0x3ee37df9`.
