# Rust vs C Performance Comparison (5 Trials)

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

| Distro (libc) | Int Median Rust/C (us) | Float Median Rust/C (us) | Alloc Median Rust/C (us) | FS Median Rust/C (us) |
|---|---:|---:|---:|---:|
| `debian-wasm32` (`glibc`) | 495 / 106 | 424 / 410 | 75 / 190 | 904 / 575 |
| `alpine-wasm32` (`musl`) | 0 / 99 | 0 / 425 | 0 / 89 | 0 / 335 |
