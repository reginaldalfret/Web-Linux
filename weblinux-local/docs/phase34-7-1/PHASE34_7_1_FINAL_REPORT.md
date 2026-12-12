# Phase 34.7.1 — Final Closure Report: Selective Rust Retention & Pruning

**Branch:** `phase-34.7.1-selective-rust-retention` (branched from `phase-34.7-rust-wasm32-linux-toolchain` `b4bd925`)
**Status:** **COMPLETE & VERIFIED**

## Key Outcomes
1. **Complete Audit:** Audited all 13 Rust/FFI/toolchain components (`tools/rust-wasm32/`, `runtime/cache/SharedArtifactCache.ts`, `tests/`, `scripts/`).
2. **Reproduced Benchmarks:** Measured 5-iteration post-warmup C vs Rust microbenchmarks in `debian-wasm32` on Microsoft Edge; confirmed no OS-wide performance justification for replacing C/C++ utilities, and observed ~74x binary size overhead (`867 KB` Rust vs `12 KB` C).
3. **Pruned Production Rootfs Bundles:** Removed 9 test/demo/benchmark binaries, `libweblinux_c.so`, and stray linker logs from all 6 distributions (`scripts/repack-wasm32-distros-p3471.mjs`), saving **27.78 MiB** across the 6 rootfs blobs while preserving `hasBusyBox: false`, Python 3.12.7, Git 2.47.1, and native package managers.
4. **Justified Production Retention:** Retained `/usr/bin/weblinux-verify` across all 6 distros (memory-safe SHA-256 + WASM `\x00asm` verifier with zero external dependencies) and optional build-time toolchain (`build-all.sh` defaults to `weblinux-verify`; `--with-tests` builds test fixtures separately).
5. **Simplified Cache:** Removed unused `RustArtifactKey` / `makeRustArtifactKey` from `runtime/cache/SharedArtifactCache.ts`.
6. **Verified Quality:**
   - `npx.cmd tsc --noEmit` & `npm.cmd run build` (Vite `6.4.6`): **PASS**
   - Unit tests (`tests/phase34-5/`, `34-6/`, `34-7/`, `34-7-1/`): **12/12 PASS**
   - 6-distro E2E in **Microsoft Edge** and **Google Chrome**: **12/12 PASS** (`0` page errors)
