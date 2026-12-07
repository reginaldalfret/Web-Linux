# Phase 33.1 — ELF AOT Instruction Coverage

**Verified Matrix (`RV64_INSTRUCTION_COVERAGE` in `RiscvAotTranslator.ts`):** **57** RV64I + M instructions:
- **RV64I-ALU (`13`):** `ADD`, `SUB`, `SLT`, `SLTU`, `XOR`, `OR`, `AND`, `ADDI`, `SLTI`, `SLTIU`, `XORI`, `ORI`, `ANDI`
- **RV64I-SHIFT (`6`):** `SLL`, `SRL`, `SRA`, `SLLI`, `SRLI`, `SRAI`
- **RV64I-UPPER-CF (`10`):** `LUI`, `AUIPC`, `JAL`, `JALR`, `BEQ`, `BNE`, `BLT`, `BGE`, `BLTU`, `BGEU`
- **RV64I-MEM (`11`):** `LB`, `LH`, `LW`, `LD`, `LBU`, `LHU`, `LWU`, `SB`, `SH`, `SW`, `SD` (all bounds-checked)
- **RV64I-WORD (`9`):** `ADDW`, `SUBW`, `ADDIW`, `SLLW`, `SRLW`, `SRAW`, `SLLIW`, `SRLIW`, `SRAIW`
- **RV64M (`8`):** `MUL`, `MULH`, `MULHSU`, `MULHU`, `DIV`, `DIVU`, `REM`, `REMU`
- **Unsupported (`ECALL`, `EBREAK`, `FENCE`, CSR, `A`, `F/D`):** Rejected cleanly -> `riscv-jit` fallback.
