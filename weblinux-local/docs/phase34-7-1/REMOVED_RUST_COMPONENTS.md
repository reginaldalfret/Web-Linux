# Phase 34.7.1 — Removed Rust & Test-Only Production Components

## 1. Removed from All Six Production Rootfs Bundles
Via `scripts/repack-wasm32-distros-p3471.mjs`:
- `/usr/bin/rust-wasm32-smoke` (smoke test fixture)
- `/usr/bin/rust-alloc-test` (allocator test fixture)
- `/usr/bin/weblinux-rust-std-test` (stdlib test fixture)
- `/usr/bin/weblinux-info` (redundant with `uname`, `/etc/os-release`, `/proc/meminfo`)
- `/usr/bin/weblinux-fs-check` (demonstration directory walker; redundant with `find`/`du`)
- `/usr/bin/weblinux-package-audit` (hardcoded binary existence demo)
- `/usr/bin/weblinux-rust-bench` (benchmark-only executable, `867,275 B`)
- `/usr/bin/weblinux-c-bench` (benchmark-only executable, `11,762 B`)
- `/usr/bin/weblinux-c-calls-rust` (FFI demonstration binary)
- `/usr/lib/libweblinux_c.so` (FFI demonstration shared library on glibc distros)
- Stray `*.hwjs-link.log` and `*.trap-census.hwjs-link.log` linker logs

## 2. Removed from Browser Runtime TypeScript
- `RustArtifactKey` interface and `makeRustArtifactKey()` method in `runtime/cache/SharedArtifactCache.ts` (zero production callers; superseded by `makeLibcBinaryKey()`).
