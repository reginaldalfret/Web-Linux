# Phase 35.0 — wasm32 Target ABI

- **Target Triples:** `wasm32-hwjs-linux-gnu` (Debian, Ubuntu, Arch, Fedora, openSUSE) and `wasm32-hwjs-linux-musl` (Alpine).
- **Data Model:** ILP32 (`sizeof(void*) == 4`, little-endian).
- **C/C++ Compilers:** `brintcc` (Clang 22.0.0) and `brintc++` (`libc++.a` + `libc++abi.a` + `cxa_hwjs_status_channel.cpp.o`) with `HwjsCoroutinize` and `HwjsEHPreLower` passes.
- **Executable Format:** HardwareJS `wasm32` Linux coroutine-transformed Wasm modules loaded by kernel `CONFIG_BINFMT_WASM=y` (no Emscripten ABI, no generic WASI, no RISC-V JIT).
