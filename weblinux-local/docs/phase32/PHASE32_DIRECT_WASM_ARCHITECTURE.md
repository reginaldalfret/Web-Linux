# Phase 32 — Direct WebAssembly Architecture Report

**Branch:** `phase-32-native-execution` | **Module:** [`runtime/execution/DirectWasmExecutor.ts`](../../runtime/execution/DirectWasmExecutor.ts)  
**Quick Workspace:** [`runtime/execution/QuickWorkspace.ts`](../../runtime/execution/QuickWorkspace.ts)

## 1. Execution Model & Compatibility Boundary

`DirectWasmExecutor` executes standalone WebAssembly / `wasi_snapshot_preview1` binaries directly on V8's WebAssembly engine without RISC-V instruction decoding.
- **Process Model (`processModel: 'browser-native-workspace'`):** Runs in an isolated browser-native workspace rather than masquerading as a Linux kernel PID. Linux ELF binaries (`requiresLinuxKernelProcess: true`) are never silently redirected into `DirectWasmExecutor`.
- **Supported WASI Bindings:** `args_sizes_get`, `args_get`, `environ_sizes_get`, `environ_get`, `clock_time_get`, `fd_prestat_get`, `fd_prestat_dir_name`, `fd_fdstat_get`, `path_open`, `fd_write`, `fd_read`, `fd_seek`, `fd_close`, `random_get`, `proc_exit`.
- **Import Sandboxing:** `DirectWasmExecutor.validateModuleImports()` enforces an explicit allowlist (`['wasi_snapshot_preview1', 'wasi_unstable', 'env']` by default) and rejects disallowed host imports before instantiation (verified in `Phase 32.1`).

## 2. Measured Performance (`variant-comparison.mjs`, 5 trials + warmup)

- **3,000-iteration integer loop (`directWasmLoop3000Ms`):** `p50: 0.0552 ms` (`min: 0.0521 ms`, `max: 0.1198 ms`, `mean: 0.0762 ms`).
- **Quick Workspace end-to-end (`quickWorkspaceLoop3000Ms`, incl. SHA-256 + `ExecutionRouter.route` + WASI setup):** `p50: 0.2200 ms` (`min: 0.1780 ms`).
