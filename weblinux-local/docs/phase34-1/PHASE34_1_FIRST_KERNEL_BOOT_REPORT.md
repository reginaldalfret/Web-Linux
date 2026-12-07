# Phase 34.1 — First Kernel Boot Report (Node + Microsoft Edge)

## 1. Node/V8 Boot (`hardwarejs/dist/hardware.js`)
- Command: `node /tmp/weblinux-wasm32-rootfs/boot/hardware.js --fs /tmp/weblinux-wasm32-rootfs --cmdline 'init=/bin/sh'`
- Output: Booted to `@hwjs:~#`, executed `uname -a`, `cat /proc/version`, `ls -la /`, `echo WEBLINUX_WASM32_BOOT_OK`, and exited cleanly (`[hardwarejs] init (pid 1) exited with status 0`, wall time `4.060s`, kernel `/proc/uptime` `1.90 8.99`).

## 2. Microsoft Edge Boot (Playwright + COOP/COEP HTTP Server)
- Reached `phase: "kernel", running: true` in `1,161.2 ms` (`@hwjs:~#` prompt).
- Executed interactively in Edge:
  - `uname -a` -> `Linux hwjs 6.12.0-wasm32-v0.1-ga6a5c6a404d3 # SMP 2026-12-05T11:18:14-08:00 wasm32 GNU/Linux`
  - `echo EDGE_WASM32_BOOT_OK` -> `EDGE_WASM32_BOOT_OK`
- Screenshot captured at [edge-wasm32-linux-boot.png](file:///E:/Web-Linux/weblinux-local/tests/screenshots/phase34-1/edge-wasm32-linux-boot.png).
