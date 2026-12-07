# Phase 34.1 — musl Sysroot & BusyBox 1.37.0 Build Report

- **UAPI & musl Sysroot:** Installed kernel UAPI headers (`make -C distros/common uapi-headers`) and built `musl-1.2.5` (`b680d89082c260fd32a9ca8d3fea881da0262e44`), `musl-bc`, `musl-bc-pic`, `libclang_rt.builtins-wasm32.a`, `hwjs_user_entry.bc`, and `hwjs_user_rt.bc` via `brintium/sysroot`. (Note: `glibc` arm was not built since `glibc` submodule was omitted in favor of `musl-busybox`.)
- **BusyBox 1.37.0 (`be7d1b7b1701d225379bc1665487ed0871b592a5`):**
  - Built unmodified via `make -C distros/linux-6.12-musl-busybox JOBS=4 build` (`brintcc` + `HwjsCoroutinize` coro arm).
  - **Output Artifact:** `busybox.wasm` (`3,986,821` bytes, SHA-256 `0847aedc9f64a2da5a7e93e057c7848509db95d45315934ec7aca6f03149ba82`, `WebAssembly.validate() === true`, `4` imports, `105` exports).
