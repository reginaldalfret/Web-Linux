# Web Linux Runtime Architecture (Phase 30 Hardened)

1. **Kernel & Worker Runtime (`apps/web/public/linux.js`, `linux-worker.js`)**:
   - RISC-V 64-bit NOMMU Linux (`vmlinux-wasm64_nommu.wasm`) executing across Web Workers sharing `WebAssembly.Memory` (`memory64` + `SharedArrayBuffer`).
   - `jit_modules` and `dl_modules` distribution is restricted to userland `task` workers (`is_kernel_thread` and `cpu`/`task_end`/`spare` workers excluded), with `512 MiB` LRU eviction cap on `>= 8 GiB` hosts.
2. **Networking & Relay Validation (`runtime/network/relayConfig.ts`)**:
   - Disabled by default; explicit opt-in validated via `validateRelayConfig()` (`wss://` required remotely; explicit `allowLocalLoopback` required for loopback; never falls back to `ws://127.0.0.1:8081`).
   - `linux.js` reports live `net_connected()` / `on_net_state` transitions to `WasmLinuxAdapter.ts`, with bounded exponential backoff (`2s`–`30s`) and clean socket/timer teardown in `terminate()`.
3. **OPFS Crash-Safe Storage (`apps/web/public/disk-worker.js`, `runtime/storage/OpfsDurability.ts`)**:
   - Two-phase commit with dual-slot metadata (`meta`, 2 × 64-byte CRC32 slots) AND dual-generation block map slots (`map`, `HEADING + (generation % 2) * place.byteLength`), plus non-destructive upgrade of legacy single-slot disks.
4. **JIT Persistence (`apps/web/public/jitcache.js`)**:
   - SharedArrayBuffer store (`MAGIC=RJC1`, `VERSION=2`) keyed by `/rv.sha256`, with full per-slot index bounds checking in `restore()` and telemetry via `jitcache.stats`.
5. **Graphics (`apps/web/public/display.js`, `gpu-exec.js`)**:
   - Host composition supports WebGPU (`WebGPUBackend`), WebGL2, and 2D fallback; guest OpenGL/QRhi (`GALLIUM_DRIVER=virpipe`, `rvgpu-0`) executes via `vrend` worker when `rvgpu-0.ready` is present, with automatic software fallback otherwise.
6. **Capabilities (`runtime/capabilities/browserCapabilities.ts`)**:
   - Probes all 9 browser capabilities (`SUPPORTED` / `DEGRADED` / `UNAVAILABLE`) via functional validation rather than API presence checks.
