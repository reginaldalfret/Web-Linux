# Phase 34.4 Architecture

All six `wasm32` distribution profiles run natively on `vmlinux.wasm` (Linux 6.12.0, `wasm32-hwjs-linux-6.12`) via HardwareJS Virtio-FS backed by isolated per-distro OPFS directories (`weblinux-wasm32-fs-<distroId>`). Rootfs bundles omit `/dev`, `/proc`, `/sys`, and `/tmp` because `hardwarejs` presents those four boot mountpoints automatically.
