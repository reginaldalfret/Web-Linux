# Phase 34.1 — Rootfs & Init Architecture

- **Virtio-FS Rootfs:** Served via `fs-tunnel` / `MemoryGuestRoot` with `/boot/vmlinux.wasm`, `/bin/busybox`, `/sbin/init` -> `../bin/busybox`, and BusyBox applet symlinks (`/bin/sh`, `/bin/ash`, `/bin/uname`, `/bin/cat`, `/bin/ls`, `/bin/echo`).
- **Dynamic Boot Mountpoints:** Verified in Edge boot testing that `hardwarejs` dynamically presents `/dev`, `/proc`, `/sys`, and `/tmp` at boot and explicitly refuses roots that pre-populate those directories (`REFUSING to boot — root filesystem mountpoints`).
