# glibc 2.43 Integration Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- `wasm32-hwjs-linux-gnu` binaries dynamically link `libc.so` (`9.1 KB` for `rust-wasm32-smoke`, `811 KB` for `weblinux-info`) and run on Debian, Ubuntu, Arch, Fedora, and openSUSE.
- Verified `dlopen("/usr/lib/libweblinux_c.so", RTLD_NOW)` + `dlsym("weblinux_c_add")` returning `42`.
