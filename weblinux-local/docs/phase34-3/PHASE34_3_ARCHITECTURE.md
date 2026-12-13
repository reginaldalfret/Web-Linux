# Phase 34.3 — Six-Distribution wasm32 Architecture

- Shared kernel: `vmlinux.wasm` launched per distribution with its own rootfs bundle (`/disk/wasm32-distros/<id>/{rootfs.json,blob}`) and isolated OPFS store (`weblinux-wasm32-fs-<id>`).
- Legacy RISC-V KDE Plasma profiles remain preserved behind the `Legacy RISC-V (KDE Plasma)` toggle in `Landing.tsx`.
