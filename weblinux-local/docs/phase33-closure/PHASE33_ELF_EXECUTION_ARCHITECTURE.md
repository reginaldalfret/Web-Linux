# Phase 33.1 — ELF Execution Architecture

- **Guest Runtime Path:** In production Linux boots, `vmlinux-wasm64_nommu.wasm` loads ELF binaries via `wasm_load_executable` and `rv` (inside `initramfs-wasm64_nommu.cpio.gz`), which translates RISC-V blocks to Wasm via `__rv_jit_install` (`linux-worker.js`) and persists them in `jitcache.js` (`"RJC1"`).
- **Phase 33.1 ELF AOT Path (`ElfAotPipeline.ts`):** Adds pre-execution static ELF64 parsing (`parseRiscvElf64`), RV64I+M AOT lowering (`translateRv64ToWasm`), `.rodata`/`.data` segment initialization, cryptographic ELF->Wasm identity binding, and `ExecutionRouter` dispatch, while preserving `riscv-jit` fallback for dynamic (`PT_DYNAMIC`/`PT_INTERP`), relocated (`SHT_RELA`/`SHT_REL`), or syscall-using (`ECALL`) ELFs.
