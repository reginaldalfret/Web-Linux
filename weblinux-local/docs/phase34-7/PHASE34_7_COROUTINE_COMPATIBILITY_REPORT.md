# LLVM & HwjsCoroutinize Compatibility Report

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- Verified `HwjsCoroutinize.so` whole-program preemption (`open_fns=0`, `open_back_edges=0`, `verdict=whole-program`) across all compiled Rust `no_std`, `alloc`, and `std` binaries.
- Verified recursive coroutine execution (`fib12=144` in `rust-alloc-test`, `fib14=377` in `weblinux-rust-std-test`) and blocking syscalls (`std::fs`, `std::process::Command`) on real Linux 6.12 `vmlinux.wasm`.
