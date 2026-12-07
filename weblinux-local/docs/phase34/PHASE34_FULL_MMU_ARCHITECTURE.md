# Phase 34 — Full-MMU Architecture

**Implemented Subsystem:** [`runtime/wasmLinux/WasmMemoryManager.ts`](../../runtime/wasmLinux/WasmMemoryManager.ts)
- Models per-PID isolated `AddressSpace` with `4 KiB` virtual pages (`PAGE_SIZE = 4096`), `PROT_READ`, `PROT_WRITE`, `PROT_EXEC`, demand-zero `brk()`, `mmap()`, `munmap()`, `mprotect()`, and Copy-on-Write `cloneCow()` for `fork()`.
- Enforces `SIGSEGV` faults on unmapped accesses and read-only page writes (`Phase 34.3`).
- Browser physical memory is never accessed directly; all allocations reside within browser-managed WebAssembly/JS memory buffers.
