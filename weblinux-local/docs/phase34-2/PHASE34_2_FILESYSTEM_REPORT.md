# Phase 34.2 — Filesystem Report

- **Root Mount:** Real Linux 6.12 `virtio-fs` root `/` served over `MessagePort` (`serveFsViewTunnel`) from `wasm32-provider.js`.
- **Dynamic Kernel Mounts:** `/dev` (`devtmpfs`), `/proc` (`procfs`), `/sys` (`sysfs`), and `/tmp` (`tmpfs`) are mounted dynamically by the kernel/runtime; pre-creating them on the rootfs is intentionally omitted.
- **Mutable Operations Implemented:** Extended `MemoryGuestRoot` with `mkdir`, `symlink`, `unlink`, and `fsync` so directory creation and file operations work through Linux VFS -> `virtio-fs` without `Function not implemented` errors.
