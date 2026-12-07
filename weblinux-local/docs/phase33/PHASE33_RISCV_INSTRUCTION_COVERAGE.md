# Phase 33 — RISC-V Instruction Coverage Matrix

**Module:** [`runtime/execution/aot/RiscvAotTranslator.ts`](../../runtime/execution/aot/RiscvAotTranslator.ts) (`RV64_INSTRUCTION_COVERAGE`)

| Family | Supported Instructions | Count | Wasm Lowering | Differential Status |
|---|---|---:|---|---|
| **RV64I-ALU** | `ADD`, `SUB`, `SLT`, `SLTU`, `XOR`, `OR`, `AND`, `ADDI`, `SLTI`, `SLTIU`, `XORI`, `ORI`, `ANDI` | `13` | `i64` ops + `i64.extend_i32_u` | **PASS** (`Phase 33.2`, `33.4`) |
| **RV64I-SHIFT** | `SLL`, `SRL`, `SRA`, `SLLI`, `SRLI`, `SRAI` | `6` | `i64.and(63)` + `shl`/`shr_u`/`shr_s` | **PASS** (`Phase 33.2`) |
| **RV64I-UPPER-CF** | `LUI`, `AUIPC`, `JAL`, `JALR`, `BEQ`, `BNE`, `BLT`, `BGE`, `BLTU`, `BGEU` | `10` | `loop` + `br_table` PC dispatch | **PASS** (`Phase 33.2`) |
| **RV64I-MEM** | `LB`, `LH`, `LW`, `LD`, `LBU`, `LHU`, `LWU`, `SB`, `SH`, `SW`, `SD` | `11` | Bounds-checked (`i32.gt_u` trap) `i64.load*`/`store*` | **PASS** (`Phase 33.2`) |
| **RV64I-WORD** | `ADDW`, `SUBW`, `ADDIW`, `SLLW`, `SRLW`, `SRAW`, `SLLIW`, `SRLIW`, `SRAIW` | `9` | `i32` op -> `i64.extend_i32_s` | **PASS** (`Phase 33.2`, `33.4`) |
| **RV64M** | `MUL`, `MULH`, `MULHSU`, `MULHU`, `DIV`, `DIVU`, `REM`, `REMU` | `8` | `i64.mul`, 128-bit limb helpers, safe div/rem | **PASS** (`Phase 33.3`, `33.4`) |
| **Unsupported (Fallback)** | `ECALL`, `EBREAK`, `FENCE`, CSR, `A` atomics, `F/D` float | — | Controlled rejection -> `riscv-jit` | **PASS** (`Phase 33.4`) |

**Total Verified AOT Instructions:** **57** (`Phase 33.1`).
