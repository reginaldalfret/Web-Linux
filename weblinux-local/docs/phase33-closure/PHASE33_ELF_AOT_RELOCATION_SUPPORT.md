# Phase 33.1 — ELF AOT Relocation Support

- **Current Scope:** Static `ET_EXEC` RISC-V ELF64 binaries without `PT_DYNAMIC`, `PT_INTERP`, `SHT_RELA`, or `SHT_REL`.
- **Relocated / Dynamic ELFs:** `RiscvElfParser` explicitly detects `SHT_RELA`, `SHT_REL`, `PT_DYNAMIC`, and `PT_INTERP`, and `ElfAotPipeline` routes them to `riscv-jit` (`fallbackReason` logged). Dynamic PLT/GOT and `R_RISCV_*` relocation patching are not claimed and remain future work.
