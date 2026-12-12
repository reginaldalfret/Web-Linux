# musl 1.2.5 Integration Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- `wasm32-hwjs-linux-musl` binaries statically link `musl 1.2.5` (`91 KB` for `rust-wasm32-smoke`, `1001 KB` for `weblinux-info`) and run cleanly on Alpine 3.21.
- `libc 0.2.185` was configured with `musl_v1_2_3`, `musl32_time64`, and exact `wasm32` kernel syscall numbers.
