# Phase 32 — Execution Profile Report

**Commit:** `92e3a52863ad448aa3d32eff67b0a86c83220889` (`phase-32-native-execution`)  
**Profiler:** [`runtime/performance/ExecutionProfiler.ts`](../../runtime/performance/ExecutionProfiler.ts) (`window.weblinuxProfiler`)  
**Measured Profile:** `debian-firefox` (Warm profile, Microsoft Edge, `1600x906`)

---

## 1. Startup Timeline Breakdown

| Stage | Measured Time | Share of 59.1s Boot | Notes |
|---|---|---|---|
| Page load (`pageLoadMs`) | `1,040 ms` | — | App shell + Vite runtime |
| Kernel Wasm compile (`kernelCompileMs`) | `34 ms` | `0.06%` | `vmlinux-wasm64_nommu.wasm` (`7.38 MB`) |
| JIT cache open & restore (`jitCacheOpenMs`) | `216 ms` | `0.37%` | Restored `55,174,704` bytes (`52.6 MiB`) |
| `linux()` boot call (`bootCallMs`) | `1,861 ms` | `3.15%` | Worker pool (`7` workers) & shared memory init |
| Guest shell ready (`shellReadyMs`) | `3,625 ms` | `6.13%` | Kernel + initramfs + BusyBox ready |
| Wayland active (`waylandActiveMs`) | `27,544 ms` | `46.58%` | `+23.92 s` for distro rootfs, D-Bus, `rvgpu`, `wlserver` |
| Desktop usable (`desktopUsableMs`) | `59,134 ms` | `100.0%` | `+31.59 s` for Qt 6 / QML / Plasma shell |

**Key Finding #1:** The WebAssembly Linux kernel itself is **not** the bottleneck (`34 ms` compile, `3.63 s` to shell ready). **93.87%** of total desktop boot time (`55.51 s` of `59.13 s`) is spent in userspace distro/Wayland initialization (`23.92 s`) and Qt/QML/Plasma startup (`31.59 s`).

---

## 2. RISC-V JIT & Translation Overhead

| Metric | Measured Baseline |
|---|---|
| Program Hits / Compiles | `1,898` / `4` |
| Translation Block Hits / Compiles | `20,252` / `7,608` |
| Page-Wide Module Cache Hit Rate | `72.69%` |
| Synchronous Wasm Compile Time (`compileUs`) | `3,328,790 us` (`3.33 s`) |
| Cache Hit Lookup Time (`hitUs`) | `18,185 us` (`0.018 s`) |
| Bytes Hit / Bytes Compiled | `214.76 MiB` / `64.53 MiB` |
| Kept Code Estimate (`keptKiB`) | `222,089 KiB` (`216.9 MiB`) |
| Evictions | `0` |
| `jitcache` Restored / Stored | `55.17 MB` / `66.91 MB` (`loadMs: 214 ms`, `rejected: 0`) |

**Key Finding #2:** Synchronous `new WebAssembly.Module` + `new WebAssembly.Instance` on cache misses costs `~437 us` per block (`3.33 s` total across `7,608` compiles), whereas cache hits cost `< 1 us` (`0.90 us` avg). Reducing duplicate compilations across long-lived workers and avoiding `64 MiB` GC-nudge allocations directly targets this cost.

---

## 3. Compositor, Storage, & Memory

- **Display & GPU:** `webgpu` + `vrend`, `60,118` rAF ticks, `23` renders, `60,095` skipped frames (`99.96%` idle skip rate), `59.99 FPS`.
- **Memory:** `37.19 MB` used JS heap (`42.53 MB` total JS heap), `2048 MB` allocated guest memory.

---

## 4. Recommended Optimization Priorities

1. **P1 — Existing JIT Bridge (`linux.js`, `linux-worker.js`, `jitcache.js`):** Broadcast/share newly compiled `jit_modules` and `dl_modules` across active workers, avoid full-buffer `Uint8Array` wrappers on slice, replace byte-by-byte `changed_blocks()` with `Uint32Array` word diffing, and replace `64 MiB` forced `ArrayBuffer` GC nudges with a safer threshold/smaller allocation.
2. **P2/P3/P4 — Direct-Wasm, AOT, & `ExecutionRouter`:** Bypass RISC-V emulation entirely for compatible standalone Wasm tools (`DirectWasmExecutor`), support validated AOT precompiled module bundles (`AotModuleRegistry`), and unify target selection in `ExecutionRouter`.
3. **P5 — KDE/Distro Startup & Quick Workspace:** Batch provisioning commands in `WasmLinuxAdapter.ts` to eliminate repeated TTY `runCommand` round-trips, and expose a lightweight **Quick Workspace** mode for instant Direct-Wasm / terminal tasks.
