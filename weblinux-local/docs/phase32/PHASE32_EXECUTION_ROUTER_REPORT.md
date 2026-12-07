# Phase 32 — Execution Router Report

**Branch:** `phase-32-native-execution` | **Module:** [`runtime/execution/ExecutionRouter.ts`](../../runtime/execution/ExecutionRouter.ts)

## 1. Routing & Integrity Rules

`ExecutionRouter.route(manifest, payloadBytes, rvSha256)` selects among `direct-wasm`, `aot-wasm`, and `riscv-jit` using versioned `ExecutionManifest` (`schemaVersion: 1`):
1. **Cryptographic Integrity Check:** Verifies `SHA-256` against `manifest.sha256` when `payloadBytes` is supplied; mismatches force fallback with `integrityVerified: false`.
2. **Linux Process Semantics Protection:** Any manifest with `requiresLinuxKernelProcess: true` or `binaryFormat: 'riscv64-elf'` never routes to `direct-wasm`; it uses `aot-wasm` only if a validated precompiled module exists in `AotModuleRegistry`, otherwise falling back to `riscv-jit`.
3. **Direct-Wasm Validation:** Verifies `SharedArrayBuffer` (if `threads: true`), `WebAssembly.validate(payloadBytes)`, and `DirectWasmExecutor.validateModuleImports()` before permitting `direct-wasm`.
4. **Profiler Integration:** Every decision and fallback reason is recorded in `sharedExecutionProfiler.recordRouterExecution()`.

## 2. Verification (`Phase 32.3`)

- Valid `wasm-wasi` -> `direct-wasm` (`integrityVerified: true`, `fallbackUsed: false`).
- `riscv64-elf` requesting `direct-wasm` -> safely forced to `riscv-jit` (`fallbackUsed: true`).
- Tampered SHA-256 -> rejected (`integrityVerified: false`, `fallbackUsed: true`).
