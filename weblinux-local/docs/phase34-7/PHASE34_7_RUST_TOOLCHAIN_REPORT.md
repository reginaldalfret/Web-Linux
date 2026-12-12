# Rust Toolchain Build & Configuration Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- Installed `nightly-2026-05-25` with `rust-src` in WSL.
- Built `core`, `alloc`, `compiler_builtins`, `panic_abort`, `libc 0.2.185`, and `std` via `-Z build-std` for both `wasm32-hwjs-linux-musl` and `wasm32-hwjs-linux-gnu`.
- Documented 4 minimal ABI patches under `tools/rust-wasm32/patches/` (`c_long = i32` ILP32 ABI, `unix.rs` args, direct `libc::syscall` on static `musl`, and `wasm32` Linux 6.12 syscall table in `libc 0.2.185`).
