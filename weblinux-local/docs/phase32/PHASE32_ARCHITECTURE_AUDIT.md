# Phase 32 — Execution Architecture Audit

**Commit Baseline:** `92e3a52863ad448aa3d32eff67b0a86c83220889` (`origin/main`)  
**Branch:** `phase-32-native-execution`

---

## 1. Actual Hybrid Execution Architecture

WebLinux is **not** a pure instruction emulator; it already runs a 5-layer hybrid architecture:

1. **Frontend & Compositor Chrome (`apps/web/src/`, `plasma.js`, `splash.js`):** Executes natively in the browser's V8/JS engine.
2. **Linux Kernel (`vmlinux-wasm64_nommu.wasm`, `7,380,050` bytes):** Precompiled `wasm64_nommu` WebAssembly module compiled via `WebAssembly.compile()` (`WasmLinuxAdapter.ts`) and instantiated in `linux-worker.js` sharing a `4 GiB` `WebAssembly.Memory({ initial: 30, maximum: 0x10000, shared: true, address: 'i64' })`.
3. **Userspace RISC-V JIT Bridge (`rv` in `initramfs` + `linux-worker.js` + `linux.js` + `jitcache.js`):**
   - Guest `rv` decodes RISC-V 64-bit userspace instructions, detects hot translation blocks, and emits Wasm modules via `__rv_jit_install(ptr, len, slot)` (`linux-worker.js:1378-1466`).
   - Host `linux-worker.js` compiles Wasm bytes synchronously via `new WebAssembly.Module(bytes)` + `new WebAssembly.Instance(module, imports)` and shares modules page-wide via `jit_shared` (`linux.js:636-669`) and persistently via `jitcache.js` (`"RJC1"`, OPFS + optional `jitcache.bin`).
   - Syscalls from user Wasm modules call `vmlinux_instance.exports.wasm_syscall_0..6` **directly** (Wasm-to-Wasm without a JS wrapper).
4. **Storage (`disk-worker.js`, `OpfsDurability.ts`, `OpfsManager.ts`, `VirtualBlockSource.ts`):**
   - Block requests (`wasm_driver_blk_rw`) use a 64-byte `SharedArrayBuffer` `control` word array (`Atomics.wait`/`notify`) with a 24-slot `disk-fetcher` worker pool (`FETCHERS_DEFAULT=6`, `AHEAD_FIRST=4 -> 8 -> 16`), HTTP `Range` (`206`) + object-store fallback, and dual-slot CRC32-verified OPFS A/B metadata commits.
5. **Graphics (`display.js`, `gpu-exec.js`, `rvgpu-worker.js`, `vrend.wasm`):**
   - `display.js` tracks `dirtyScene` and `wl_shm` damage rects (up to 8 rects/surface) and skips unchanged frames (`skippedFrames`).
   - `gpu-exec.js` executes VirGL streams via `vrend` or `rvgpu-worker.js` (`WebGPU`), transferring `ImageBitmap`s to the main thread compositor.

---

## 2. Observed Bottlenecks & Optimization Targets

1. **Synchronous JIT Compilation & Stale Worker Module Maps (`linux-worker.js`, `linux.js`):**
   - `jit_modules` and `dl_modules` are only cloned to workers at `init`/`assign`; long-lived workers miss newly compiled modules and duplicate `new WebAssembly.Module(bytes)` synchronously on the CPU thread.
   - `jit_account()` allocates `new ArrayBuffer(64 << 20)` per worker every 16 MiB released to nudge GC, risking multi-worker memory spikes.
2. **Main-Thread `jitcache.js` Diffing (`jitcache.js:134-155, 542-569`):**
   - `changed_blocks()` diffs the `2 MiB+` index byte-by-byte every 60s on the main thread instead of word-wise (`Uint32Array`).
3. **Absent Direct-Wasm, AOT Precompilation, & Execution Routing:**
   - Compatible standalone Wasm/WASI tools currently have no `DirectWasmExecutor` path, and `rv`-emitted Wasm modules have no AOT precompilation/bundle registry (`ExecutionRouter`).
4. **Startup & Provisioning Overhead (`WasmLinuxAdapter.ts`):**
   - `runCommand()` serializes every provisioning script through the TTY ring + regex scanner.
5. **Storage & Telemetry Visibility:**
   - `WasmLinuxAdapter.ts` does not aggregate `jit.stats()`, `dl.stats()`, `jitcache.stats`, `rvDisplay.stats`, `rvGpu.stats`, or `disk-worker` metrics into a unified `ExecutionProfiler`.
