# Phase 32 — AOT Translation Report

**Branch:** `phase-32-native-execution` | **Module:** [`runtime/execution/AotModuleRegistry.ts`](../../runtime/execution/AotModuleRegistry.ts)

## 1. Feasibility & Scope Boundaries

- **Existing `rv` Prebuilt Cache Integration:** The full guest `rv` C translator (`rv/jit.c`) lives inside `initramfs-wasm64_nommu.cpio.gz` (external to this JS/TS repository). `AotModuleRegistry` integrates with `rv.sha256` + `jitcache.js` (`"RJC1"`) without creating a second persistent OPFS cache, pre-compiling validated `0x0061736d` modules via `WebAssembly.compile()` keyed by `(appId, binarySha256, rvSha256)`.
- **RV64I/RV32I Subset AOT Translator PoC (`translateRiscvSubsetToWasm`):** Translates a verified integer/register/shift/ret subset (`ADDI`, `XORI`, `ORI`, `ANDI`, `SLLI`, `SRLI`, `ADD`, `SUB`, `XOR`, `OR`, `AND`, `SLL`, `SRL`, `JALR/RET`) into a valid `WebAssembly` module (`run(a0, a1) -> i32`), and **explicitly rejects** unsupported opcodes (e.g., `ECALL 0x73`, `LOAD`, branches) with `{ supported: false, unsupportedOpcode }` so `ExecutionRouter` falls back safely to `riscv-jit`.

## 2. Differential Verification & Performance

- **Differential Equivalence (`Phase 32.2`):** Tested across 5 input vectors (`[10,3]`, `[0,0]`, `[-5,12]`, `[0x7fffffff,1]`, `[-100,-25]`) against `runRiscvSubsetReference()`; outputs matched `100%`, and `ECALL (0x73)` was cleanly rejected.
- **Measured AOT PoC (`variant-comparison.mjs`):** `translateMs: 0.13 ms`, emitted `wasmBytes: 86` bytes, `3,000` calls `p50: 0.1277 ms`.
