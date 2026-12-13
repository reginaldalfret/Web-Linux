# Phase 34.1 — Toolchain Acquisition Plan

## Build Host & Storage Layout
- **Host OS:** Windows 11 with WSL2 `Fedora-45` (`nproc=6`, 3.5 GiB RAM + 8 GiB swap, 905 GiB free on `/`).
- **Build Isolation:** Toolchain & kernel build workspace staged at `/root/brintos-build` inside WSL2 ext4 (keeping the WebLinux git repo clean of multi-gigabyte LLVM/kernel artifacts).
- **Automated Pipeline:** Updated [build-wasm-linux.sh](file:///E:/Web-Linux/weblinux-local/tools/wasm-linux-toolchain/build-wasm-linux.sh) to clone `brintium` and `linux-in-the-browser` from GitLab HTTPS endpoints, initialize `llvm-project`, `musl`, `linux`, `busybox-1.37.0`, and `hardwarejs` submodules, and execute `./build helper llvm plugins` + `linux-6.12`.
