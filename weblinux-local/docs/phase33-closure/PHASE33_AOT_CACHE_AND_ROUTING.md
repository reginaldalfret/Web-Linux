# Phase 33.1 — AOT Cache and Execution Routing

- **Identity Binding:** `AotModuleRegistry` keys compiled modules by `(appId, elfSha256, rvSha256)` and `ElfAotPipeline` tracks `(wasmSha256, ELF_AOT_TRANSLATOR_VERSION='p33.1-rv64im-v1')`.
- **Routing (`ExecutionRouter.ts`):** Linux ELF binaries (`requiresLinuxKernelProcess: true`) verify `SHA-256`, use `aot-wasm` only when a validated precompiled module is registered, and fall back to `riscv-jit` on any mismatch or missing entry (`Phase 33.1-ELF-2` verified).
- **No Duplicate Persistent Cache:** Reuses `jitcache.js` (`"RJC1"`) for guest `rv` blocks.
