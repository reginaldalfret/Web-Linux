# Phase 34.5 Baseline Audit — Existing Caching, Storage & Loading Architecture

**Branch**: \`phase-34.5-adaptive-cache-engine\` (branched from \`0c5cd29\`, \`phase-34.4-linux-userspace-completion\`)  
**Date**: 2026-12-12

## 1. Existing Caching Systems
1. **RISC-V JIT Persistent Cache** (\`apps/web/public/jitcache.js\`): Word-wise diffing persistent JIT block cache for legacy \`riscv64\` guests. Preserved untouched.
2. **Service Worker PWA Cache** (\`apps/web/public/sw.js\`): Phase 31 cache-first shell (\`weblinux-shell-\`), runtime (\`weblinux-runtime-\`), and manifest (\`weblinux-manifests-\`) caches. Preserves HTTP \`Range\` requests for \`/disk/\`. Currently omits \`wasm32-host.html\`, \`wasm32-provider.js\`, and \`*-wasm32.json\` manifests.
3. **Browser HTTP Cache**: \`Wasm32ConsoleView.tsx\` fetches \`/disk/wasm32-linux/vmlinux.wasm\` and \`${baseUri}/blob\` with \`{ cache: 'force-cache' }\` and \`rootfs.json\` with \`{ cache: 'no-store' }\`.
4. **Telemetry** (\`runtime/performance/ExecutionProfiler.ts\`): Existing central performance profiler.

## 2. Existing Storage & Filesystem Architecture
- **OPFS Manager** (\`runtime/filesystem/OpfsManager.ts\`): Manages OPFS support detection, quota estimation (\`navigator.storage.estimate()\`), persistence requests, and legacy disk inspection.
- **OPFS Crash Durability** (\`runtime/storage/OpfsDurability.ts\`): Dual-generation CRC32 metadata commit protocol.
- **wasm32 Guest OPFS Persistence** (\`apps/web/public/wasm32-provider.js\`): Hydrates per-distribution OPFS directory \`weblinux-wasm32-fs-<distroId>/state.json\` over an in-memory \`HardwareJS\` root tree (\`MemoryGuestRoot\` proxy) and flushes \`/home\`, \`/root\`, \`/etc\`, \`/var\` mutations with a 150 ms debounce and explicit \`fsync()\` / teardown flush.
- **Kernel Page Cache**: Linux 6.12 \`vmlinux.wasm\` runs its own real Linux VFS & page cache over the Virtio-FS / FUSE tunnel provided by \`hardware.js\`.

## 3. Identified Performance Bottlenecks in Current Loading Path
1. **Repeated 45.8 MB Kernel Validation, SHA-256 Hashing & Compilation**: Every distribution launch and Stop/Start cycle in \`Wasm32ConsoleView.tsx\` re-fetches \`vmlinux.wasm\` (45,811,002 B), allocates two extra 45.8 MB \`Uint8Array\` copies inside \`WasmKernelLoader.loadAndVerify()\`, re-computes SHA-256, calls \`WebAssembly.compile()\`, and discards the compiled \`WebAssembly.Module\` before \`hardware.js\` compiles it again inside the iframe.
2. **No In-Memory Adaptive RAM Cache**: Switching between \`debian-wasm32\`, \`ubuntu-wasm32\`, \`arch-wasm32\`, \`fedora-wasm32\`, \`opensuse-wasm32\`, and \`alpine-wasm32\` (or Stop/Start) re-reads 74.73 MB \`glibc\` / 30.98 MB \`musl\` rootfs blobs from HTTP cache on every boot with zero RAM reuse, zero request coalescing, and zero memory-pressure management.
3. **No OPFS Content-Addressed Shared Cache**: Identical immutable artifacts (\`vmlinux.wasm\`, \`hardware.js\`, shared \`glibc\`/\`musl\` runtime binaries) are not cached in a shared SHA-256 content-addressed OPFS store (\`weblinux-cache/\`).
4. **No Startup-Aware Prefetching or Cache Diagnostics UI**: No bounded prefetching or user-visible cache telemetry/disposal controls exist.
