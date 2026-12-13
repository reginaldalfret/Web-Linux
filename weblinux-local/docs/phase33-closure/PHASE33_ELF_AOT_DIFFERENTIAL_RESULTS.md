# Phase 33.1 — ELF AOT Differential Results

**Test Suites:** [`elf-aot-integration.test.mjs`](../../tests/phase33-closure/elf-aot-integration.test.mjs), [`aot-differential.test.mjs`](../../tests/phase33/aot-differential.test.mjs)

- **`Phase 33.1-ELF-1`:** Real static ELF64 (`1,488` bytes, `.text` + `.rodata` `"WebLinux-ELF-AOT"`, `LUI`, `LBU`, `MUL`, `BLT`, `JAL`, `JALR`) executed end-to-end via `ElfAotPipeline`, matching JS reference output (`24.90 ms` incl. SHA-256 + compile).
- **`Phase 33.1-ELF-2`:** Verified controlled fallback to `riscv-jit` for `PT_DYNAMIC`, `SHT_RELA`, `ECALL` (`0x73`), bad magic, `e_machine=62`, OOB entry point, and tampered ELF bytes.
- **`Phase 33.1`–`33.4`:** Verified all 57 instructions, M-extension edge cases, bounds trap (`memLimit=16`), and `200` seeded PRNG trials.
