# Rust core & alloc Qualification Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- `rust-alloc-test` uses `core` + `alloc` with `LibcAlloc` (`malloc`/`free` `GlobalAlloc`), exercising `Vec`, `String`, `BTreeMap`, `Box`, and recursive coroutine calls (`RUST_ALLOC_OK sum=385 fib12=144`) across all 6 distributions.
