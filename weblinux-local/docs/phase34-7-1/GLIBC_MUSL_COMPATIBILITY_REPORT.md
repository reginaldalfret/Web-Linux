# Phase 34.7.1 — glibc & musl Compatibility Report

- **glibc 2.43 target (`wasm32-hwjs-linux-gnu.json`):** Used to build `/usr/bin/weblinux-verify` for Debian, Ubuntu, Arch, Fedora, and openSUSE. Zero test-only `libweblinux_c.so` shipped.
- **musl 1.2.5 target (`wasm32-hwjs-linux-musl.json`):** Used to build `/usr/bin/weblinux-verify` for Alpine (`alpine-wasm32`). Verified no glibc binaries or libraries leak into Alpine.
- Both targets preserve `arch: "wasm32"`, `os: "linux"`, `vendor: "hwjs"`, ILP32 ABI, and `brint-rust-ld` linking with `HwjsCoroutinize`.
