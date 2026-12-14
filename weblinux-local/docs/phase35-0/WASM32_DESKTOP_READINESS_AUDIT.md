# Phase 35.0 — wasm32 Desktop Readiness Audit

Tested live inside `debian-wasm32` (`Linux 6.12.0-wasm32-v0.1-ga6a5c6a404d3`, `p350-abi-probe` + `p350-cxx-probe`):

| Capability | Kernel Config (`wasm32_defconfig`) | Live Guest Probe Result | Status |
|---|---|---|---|
| Pointer size / ABI | `arch/wasm32` ILP32 | `sizeof_ptr=4` | PASS |
| Process spawn | `CONFIG_MMU=y`, `CONFIG_BINFMT_WASM=y` | `fork_waitpid=PASS exit=7` | PASS |
| Unix domain sockets | `CONFIG_UNIX=y` | `socketpair_unix=PASS`, `af_unix_bind_accept=PASS` | PASS |
| Event loop | `epoll`, `eventfd` | `epoll_eventfd=PASS n=1` | PASS |
| Shared memory | `CONFIG_TMPFS=y`, `mmap` | `mmap_shared=PASS val=0x12345678` | PASS |
| POSIX threads | `CONFIG_SMP=y` | `pthread=PASS val=42` | PASS |
| Framebuffer | `CONFIG_FB=y`, `CONFIG_DRM_FBDEV_EMULATION=y` | `fb0=PASS res=1057x796 bpp=32`, `fb0_mmap_draw=PASS` | PASS |
| DRM device | `CONFIG_DRM=y` | `dri_card0=PASS errno=0` | PASS |
| Input device | `CONFIG_VIRTIO_INPUT=y` | `input_event0=PASS errno=0` | PASS |
| C++20 + Exceptions | `libc++` + `libc++abi` + `HwjsEHPreLower` | `P350_CXX_PROBE_OK sum=60 caught=true` | PASS |
