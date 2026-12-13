# Phase 34 — Reference Architecture Study

**Branch:** `phase-34-wasm-native-linux` | **Base:** `865a962faa47341f75c6c0f1694bd4e2725a85cc`

| Capability | Current WebLinux | Wabuntu (brintOS) | Unkernel (`pithings/unkernel` `c035669c`) |
|---|---|---|---|
| **Kernel execution** | WebAssembly (`vmlinux-wasm64_nommu.wasm`) | WebAssembly | WebAssembly |
| **Kernel architecture** | `wasm64_nommu` (Linux `7.0.0+`, clang `18.1.2`) | `arch/wasm32` (Linux `6.12` port) | Linux Wasm kernel port |
| **Userspace** | RISC-V ELF (`rv` + Wasm JIT + `jitcache.js`) | Wasm-native (`musl`/`glibc` `wasm32-hwjs`) | ARM64 ELF via `kwemu` Zig emulator/JIT |
| **CPU instruction emulation** | Yes (`rv` for RISC-V userspace) | No (rebuilt Wasm-native binaries) | Yes (`kwemu` for ARM64) |
| **Full MMU** | No (NOMMU, `vfork` not implemented) | Documented MMU (`binfmt_wasm`) | Sv39/Sv48 hardware-style page tables |
| **Task suspension** | Worker-to-worker `Atomics` + `Trap` unwind | `HwjsCoroutinize` LLVM pass | JSPI (`WebAssembly.Suspending`) |
| **Zero-install browser** | Yes | Yes | Yes |

**Upstream Availability Verified:** `pithings/unkernel.git` is accessible at `c035669cf3d5b7dc912de8682f9c569823006862`; `brintos/hwjs-cc.git` and `brintos/llvm-project.git` returned `Repository not found` during Phase 34 verification.
