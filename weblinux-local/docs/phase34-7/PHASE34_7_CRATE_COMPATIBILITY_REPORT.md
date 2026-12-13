# Crate Compatibility Matrix

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

| Category | Status | Notes |
|---|---|---|
| `core` / `no_std` | PASS | Built via `-Z build-std=core` |
| `alloc` | PASS | Built with `LibcAlloc` (`malloc`/`free`) |
| `std` | PASS | `env`, `fs`, `io`, `time`, `collections`, `process` |
| `libc 0.2.185` | PASS | Patched for `wasm32-hwjs-linux-{gnu,musl}` |
| FFI / `staticlib` | PASS | Static & dynamic `dlopen` verified |
| Networking / Multi-thread | LIMITED | Single-thread `wasm32`; networking disabled by default |
