# Phase 33.1 — ELF AOT Pipeline

**Modules:** [`RiscvElfParser.ts`](../../runtime/execution/elf/RiscvElfParser.ts), [`ElfAotPipeline.ts`](../../runtime/execution/elf/ElfAotPipeline.ts)

1. `parseRiscvElf64(elfBytes)` validates ELF64 magic, little-endian encoding, `EM_RISCV=243`, `PT_LOAD` bounds, entry point containment, and rejects `PT_DYNAMIC`, `PT_INTERP`, `SHT_RELA`, `SHT_REL`.
2. `ElfAotPipeline.prepareElf()` extracts `.text` (or executable `PT_LOAD`), lowers 32-bit instructions via `translateRv64ToWasm()`, validates with `WebAssembly.validate()`, computes `elfSha256` & `wasmSha256`, and registers the compiled module in `AotModuleRegistry` (`p33.1-rv64im-v1`).
3. `ElfAotPipeline.executePreparedElf()` routes via `ExecutionRouter.route()`, loads `.rodata`/`.data` into guest linear memory, and invokes `run(a0, a1, memLimit)`.
