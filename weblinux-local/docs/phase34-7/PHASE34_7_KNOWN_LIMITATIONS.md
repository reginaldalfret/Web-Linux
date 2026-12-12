# Known Limitations

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

- `wasm32-hwjs-linux-{gnu,musl}` currently use `singlethread: true` in the target spec; multi-threaded `std::thread::spawn` requires shared-memory wasm atomics support in HardwareJS.
- `musl` targets static linking; `dlopen` dynamic `.so` FFI is qualified on `glibc` (`libweblinux_c.so`).
- On static `musl`, `std::fs::symlink_metadata` / `std::fs::metadata` have a `statx`/`stat64` `FileAttr` limitation (use `entry.file_type()` / `fs::File::open` where needed), and `std::time::Instant` reports `0 us` sub-millisecond deltas.
- Network sockets in guest `std::net` remain disabled by default under Phase 30 network-safety policy.
