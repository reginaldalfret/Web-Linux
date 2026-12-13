# Phase 34.1 — Failure & Blocker Log

| ID | Category | Finding / Resolution |
| --- | --- | --- |
| `W34-001`..`W34-005` | Source Recovery | **RESOLVED:** `github.com/brintos/*` was 404; recovered all official repos on `https://gitlab.com/brintos`. |
| `W34-010` | Kernel Link | **RESOLVED:** `libhwjs-rt.so` required `builtins-wasm32-pic.bc`; resolved by running `make -C brintium/sysroot builtins-pic`. |
| `W34-014` | Rootfs Mountpoints | **RESOLVED:** `hardwarejs` refuses pre-created `/dev`, `/proc`, `/sys`, `/tmp`; resolved by omitting them from `tree/manifest.json`. |
| `W34-018` | `glibc` Sysroot | **DEFERRED (Non-blocking):** `brintium/sysroot` `glibc-libc` requires `glibc` submodule; `musl` sysroot + `BusyBox 1.37.0` built and booted cleanly without `glibc`. |
| `W34-019` | Git Repo Size | **INTENTIONAL:** Large built binaries (`vmlinux.wasm` 45.8 MB, `busybox.wasm` 3.98 MB, LLVM build) are staged outside git in `D:\weblinux-disks\phase34-1-artifacts\` and WSL `/root/brintos-build`. |
