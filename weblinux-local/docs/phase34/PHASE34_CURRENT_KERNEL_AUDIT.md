# Phase 34 — Current Kernel Audit (`vmlinux-wasm64_nommu.wasm`)

Inspected directly from [`apps/web/public/runtime/vmlinux-wasm64_nommu.wasm`](../../apps/web/public/runtime/vmlinux-wasm64_nommu.wasm), [`linux.js`](../../apps/web/public/linux.js), and [`linux-worker.js`](../../apps/web/public/linux-worker.js):

1. **Kernel Version & Compiler:** `Linux version 7.0.0+` compiled with `clang version 18.1.2` (`7,380,050` bytes, SHA-256 `31287a56f4d80f5767dc2e07abf1986a3722a6fb6f1bef72d714d189a2e65c49`).
2. **ABI Surface:** `20` `env.*` imports (`memory`, `wasm_user_mode_tail`, `wasm_create_and_run_task`, `wasm_serialize_tasks`, `wasm_load_executable`, `wasm_driver_blk_rw`, `wasm_driver_net_tx/rx`, `wasm_driver_fb_show`, `wasm_driver_hvc_get/put`, `wasm_driver_input_rx`, etc.) and `10,994` exports (`start_kernel`, `mm_core_init`, `sched_init`, `fork_init`, `vfs_caches_init`, `wasm_syscall_0..6`).
3. **Memory & NOMMU Constraints:** Uses a single shared `4 GiB` `WebAssembly.Memory({ initial: 30, maximum: 0x10000, shared: true, address: 'i64' })`. `vfork()` is unimplemented (`vfork() is not implemented yet, use clone() instead!`), and processes share the linear memory without hardware page-table isolation.
4. **Userspace Execution:** `wasm_load_executable` loads `rv` (verified against `/rv.sha256`), which translates RISC-V ELF instructions into Wasm blocks installed via `__rv_jit_install` and invoked with direct Wasm-to-Wasm `wasm_syscall_0..6`.
5. **Reusable vs Redesign:** Existing OPFS (`disk-worker.js`, `OpfsDurability.ts`), GPU (`display.js`, `gpu-exec.js`, `vrend`), relay security (`relayConfig.ts`), and `WasmKernelLoader` are reusable; full-MMU `fork()`/`mmap()` requires `AddressSpace` isolation (`WasmMemoryManager.ts`) + coroutine/JSPI task suspension.
