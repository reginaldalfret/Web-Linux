# Phase 34.2 — Baseline Repository & Artifact Audit

- **Starting Commit:** `382a06c5dc4025ce44b8db07c0a2ef8d94db1614` (`phase-34.1-wasm-linux-boot`)
- **Feature Branch:** `phase-34.2-wasm32-app-integration` (`main` untouched)
- **Verified Artifacts (`D:\weblinux-disks\wasm32-linux\`):**
  - `vmlinux.wasm`: `45,811,002` bytes, SHA-256 `3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540`, `14` imports (`env.kernel_memory`, `hwjs_suspend.park`, `linux.*`), `160` exports.
  - `busybox.wasm`: `3,986,821` bytes, SHA-256 `0847aedc9f64a2da5a7e93e057c7848509db95d45315934ec7aca6f03149ba82`, `4` imports (`env.user_memory`, `linux.syscall`, `env.__hwjs_status_channel_addr`, `hwjs_suspend.park`), `105` exports.
  - `hardware.js`: `4,677,945` bytes, SHA-256 `c5dc4808cd888f4dc4b1ef97e1beba6e881a4a2a4e35ba7c2a266b1767b572a8`.
- **Licensing:** `vmlinux.wasm` & `busybox.wasm` (GPL-2.0) and `hardware.js` are served outside git via `/disk/wasm32-linux/` (`D:\weblinux-disks\wasm32-linux\`).
