# Phase 34.1 — Kernel Build Report

- **Command:** `make -C distros/common/linux-6.12 JOBS=4 all` (after `make -C brintium/sysroot JOBS=4 builtins-pic`).
- **Output Artifact:** `vmlinux.wasm` (staged at `D:\weblinux-disks\phase34-1-artifacts\vmlinux.wasm`)
  - **Size:** `45,811,002` bytes (`44 MiB`)
  - **SHA-256:** `3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540`
  - **WebAssembly.validate:** `true`
  - **Imports / Exports:** `14` imports (`env.kernel_memory`, `linux.now_ns`, `linux.dmesg`, `linux.raw_copy_from_user`, `hwjs_suspend.park`, etc.), `160` exports (`__wasm_call_ctors`, `wasm_start_kernel`, `wasm_syscall`, `hwjs_done`, etc.).
  - **Banner:** `Linux version 6.12.0-wasm32-v0.1-ga6a5c6a404d3 (hwjs@linux-in-the-browser) (clang version 22.0.0git (76768a57d11619b4e145cdc8d879e9253327826d), LLD 22.0.0)`
