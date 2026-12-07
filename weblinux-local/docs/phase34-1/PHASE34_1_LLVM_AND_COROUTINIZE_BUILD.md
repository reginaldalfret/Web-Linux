# Phase 34.1 — LLVM 22.0.0git & HwjsCoroutinize Build Report

## Command & Configuration
- Executed in WSL `Fedora-45` (`gcc 16.2.1`, `cmake 4.3.0`, `ninja 1.13.2`, `lld 23.1.6`):
  `./build --jobs=4 --link-jobs=1 helper llvm plugins`
- **Built Artifacts:**
  - `helper`: `/root/brintos-build/brintium/libexec/brint-tool` (WABT validator)
  - `llvm`: `/root/brintos-build/brintium/llvm-project/build/bin/{clang,wasm-ld,opt,llvm-config,llvm-ar,llvm-nm,llvm-ranlib,llvm-link,llvm-objcopy,llvm-strip,llvm-objdump,llvm-readelf}` (`22.0.0git`, 3,806 Ninja targets)
  - `plugins`: `/root/brintos-build/brintium/pass/coroutinize/build/` — `HwjsCoroutinize.so`, `HwjsEHPreLower.so`, `HwjsRetAttrTruth.so`, `HwjsDescriptorEmit.so`, `HwjsSplit.so`, `HwjsNullCheck.so` (all verified loading into `opt`).
