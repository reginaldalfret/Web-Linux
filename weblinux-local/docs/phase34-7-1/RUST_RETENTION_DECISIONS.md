# Phase 34.7.1 — Rust Retention Decisions

## Policy Summary
- **Production guest rootfs:** Retain only `/usr/bin/weblinux-verify` (`weblinux-verify` crate). Zero benchmark, demo, smoke, or FFI-test binaries are shipped in production distribution bundles.
- **Optional build-time infrastructure:** Keep `tools/rust-wasm32/targets/wasm32-hwjs-linux-{gnu,musl}.json`, `tools/rust-wasm32/bin/brint-rust-ld`, `tools/rust-wasm32/patches/`, `tools/rust-wasm32/shims/`, and `tools/rust-wasm32/build-all.sh` (default builds only `weblinux-verify`; `--with-tests` builds test crates into `p347-staging-tests`).
- **Browser runtime & booting:** Rust is completely optional; none of the 6 distributions depend on Rust to boot or execute Linux userspace programs (`bash`, `coreutils`, `python3`, `git`, `dpkg`, `pacman`, `rpm`, `apk`).
- **Cache layer:** Removed unused `RustArtifactKey` and `makeRustArtifactKey` from `runtime/cache/SharedArtifactCache.ts`, preserving `makeLibcBinaryKey` for libc-isolated binaries.
