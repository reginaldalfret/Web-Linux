# Custom Rust Target Specifications Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- `tools/rust-wasm32/targets/wasm32-hwjs-linux-gnu.json`: `arch="wasm32"`, `os="linux"`, `vendor="hwjs"`, `env="gnu"`, `target-family=["unix","wasm"]`, `relocation-model="pic"`, `linker="brint-rust-ld-gnu"`.
- `tools/rust-wasm32/targets/wasm32-hwjs-linux-musl.json`: `arch="wasm32"`, `os="linux"`, `vendor="hwjs"`, `env="musl"`, `target-family=["unix","wasm"]`, `relocation-model="static"`, `linker="brint-rust-ld-musl"`.
