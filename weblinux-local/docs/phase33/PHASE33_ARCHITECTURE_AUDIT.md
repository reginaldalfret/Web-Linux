# Phase 33 — Architecture Audit

**Branch:** `phase-33-compatibility-stabilization`  
**Base Commit:** `06d7f74deda1e1e972a32d6eb28adb60c072d876` (`origin/phase-32-native-execution`)  
**Production `main`:** `92e3a52863ad448aa3d32eff67b0a86c83220889` (untouched)

## 1. Phase 32 Architecture Preserved
- **Profiling:** [`runtime/performance/ExecutionProfiler.ts`](../../runtime/performance/ExecutionProfiler.ts) (`window.weblinuxProfiler`).
- **Execution Targets & Router:** [`DirectWasmExecutor.ts`](../../runtime/execution/DirectWasmExecutor.ts), [`QuickWorkspace.ts`](../../runtime/execution/QuickWorkspace.ts), [`AotModuleRegistry.ts`](../../runtime/execution/AotModuleRegistry.ts), [`ExecutionRouter.ts`](../../runtime/execution/ExecutionRouter.ts).
- **Kernel & Userspace JIT Bridge:** `vmlinux-wasm64_nommu.wasm`, `linux.js`, `linux-worker.js`, `jitcache.js` (`"RJC1"`).
- **Storage & GPU:** `disk-worker.js`, `OpfsDurability.ts`, `display.js`, `gpu-exec.js`, `vrend.wasm`.

## 2. Phase 33 Key Audit Findings
- **Main-Thread `jit_module_push` Amplification:** Phase 32's unthrottled per-compile `jit_module_push` broadcast structured-cloned `WebAssembly.Module` objects across all live workers (including kernel threads) on the main thread, causing `170–432 ms` long tasks on Ubuntu and pushing openSUSE over `210 s`.
- **AOT Scope:** Expanded from Phase 32's 13-instruction RV32I arithmetic prototype to **57 verified RV64I + M instructions** (`RiscvAotTranslator.ts`), while full arbitrary Linux ELF AOT remains bounded because guest `rv/jit.c` is external inside `initramfs-wasm64_nommu.cpio.gz`.
