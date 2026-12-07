# Phase 33 — AOT Translation Architecture

**Modules:** [`runtime/execution/aot/RiscvAotTranslator.ts`](../../runtime/execution/aot/RiscvAotTranslator.ts), [`runtime/execution/AotModuleRegistry.ts`](../../runtime/execution/AotModuleRegistry.ts)

## 1. Lowering Design
- **Register File:** 32 `i64` WebAssembly locals (`x0..x31`), with `x0` hardwired to `0n`.
- **Control Flow:** PC-indexed `loop` + `br_table` dispatch (`pc >>> 2`) with a `1,000,000`-step guard and `JALR x0, x1, 0` (`ra == 0`) return convention.
- **Memory Safety:** Every load/store (`LB..SD`) executes `addr = i32.wrap_i64(rs1 + sext(imm))` and checks `addr + width >u memLimit || addr >u memLimit` -> `unreachable` before accessing Wasm linear memory.
- **M-Extension Semantics:** `DIV`/`DIVU`/`REM`/`REMU` explicitly handle divide-by-zero (`-1` / `a`) and `INT64_MIN / -1` (`INT64_MIN` / `0`) without Wasm traps; `MULH*` computes exact 128-bit high-half products using 32-bit limb decomposition.

## 2. Full Linux ELF AOT Boundary
- Arbitrary Linux ELF binaries still require guest `rv/jit.c` (external inside `initramfs-wasm64_nommu.cpio.gz`), dynamic linking, and kernel `wasm_syscall_0..6` bindings; therefore general ELF binaries route to `riscv-jit` unless a validated prebuilt module exists in `AotModuleRegistry`.
