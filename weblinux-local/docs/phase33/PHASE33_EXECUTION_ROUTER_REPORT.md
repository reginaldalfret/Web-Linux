# Phase 33 — Execution Router Report

**Module:** [`runtime/execution/ExecutionRouter.ts`](../../runtime/execution/ExecutionRouter.ts)

- Preserved SHA-256 verification, `WebAssembly.validate()`, `SharedArrayBuffer` check for threaded modules, and import allowlist enforcement.
- Preserved strict Linux ELF protection: `riscv64-elf` / `requiresLinuxKernelProcess: true` never routes to browser-native `direct-wasm`, falling back to `riscv-jit` when no validated AOT module is registered.
- Verified in `Phase 32.3` (`tests/phase32/phase32-execution.test.mjs`).
