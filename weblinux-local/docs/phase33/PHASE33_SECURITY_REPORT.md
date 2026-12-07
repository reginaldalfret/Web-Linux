# Phase 33 — Security & Correctness Report

- **AOT Memory Bounds:** `RiscvAotTranslator.ts` emits explicit `i32.gt_u` bounds checks before every `LB..SD` memory access, trapping safely on out-of-bounds access (`Phase 33.2`: `memLimit=16` traps on offset `256`).
- **AOT Unsupported Op Rejection:** `ECALL` (`0x73`) and unverified opcodes return `{ supported: false }` (`Phase 33.4`), preserving `riscv-jit` fallback.
- **Direct-Wasm Allowlist & Integrity:** `DirectWasmExecutor` rejects disallowed host imports (`Phase 32.1`); `ExecutionRouter` enforces SHA-256 verification and Linux ELF protection (`Phase 32.3`).
- **OPFS, Relay, & Headers:** Preserved all `OpfsDurability`, `relayConfig`, COOP/COEP, and `jitcache` `"RJC1"` integrity checks (`41/41` unit tests pass).
