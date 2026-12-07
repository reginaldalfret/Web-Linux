# Phase 34.2 — Known Limitations

1. **CLI-Only Profile (`wasm32-linux`):** Phase 34.2 qualifies Linux 6.12 `wasm32` + `musl 1.2.5` + `BusyBox 1.37.0` (`init=/bin/sh`). Wayland/KDE Plasma desktop rendering remains on the validated RISC-V 64-bit profiles.
2. **External Artifact Staging:** `vmlinux.wasm` (`45.8 MB`), `busybox.wasm` (`3.98 MB`), and `hardware.js` (`4.67 MB`) are staged in `D:\weblinux-disks\wasm32-linux\` and served via `/disk/wasm32-linux/` rather than committed into git.
3. **Persistence Scope:** OPFS persistence (`weblinux-wasm32-fs/state.json`) snapshots `/home`, `/root`, and `/etc` rather than `/tmp` (kernel `tmpfs`).
4. **Offline PWA Cache:** `vmlinux.wasm` and `busybox.wasm` are served from `/disk/wasm32-linux/` and are not precached in `sw.js` default precache list due to 45.8 MB size.
