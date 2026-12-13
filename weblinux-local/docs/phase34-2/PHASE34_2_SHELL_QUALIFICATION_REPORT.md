# Phase 34.2 — BusyBox Shell Qualification Report

- **Interactive Shell:** BusyBox `1.37.0` `ash` (`/bin/sh` -> `busybox`) running inside WebLinux React UI via HardwareJS xterm.js console.
- **Verified Commands in Edge & Chrome:**
  - `uname -a` → `Linux hwjs 6.12.0-wasm32-v0.1-ga6a5c6a404d3 # SMP 2026-12-05T11:18:14-08:00 wasm32 GNU/Linux` (PASS)
  - `uname -m` → `wasm32` (PASS)
  - `cat /proc/version` → `Linux version 6.12.0-wasm32-v0.1-ga6a5c6a404d3 ... clang version 22.0.0git` (PASS)
  - `cat /proc/uptime`, `pwd`, `ls /` (`sbin`), `ls /bin` (`busybox`), `echo WEBLINUX_WASM32_OK` (PASS)
  - `mkdir -p /tmp/weblinux-test && echo "Persistent Linux test" > /tmp/weblinux-test/test.txt && cat ... && ls -la ...` (PASS)
  - `id; whoami; date; env; mount; dmesg | head -n 3; ps; free` → observed real kernel threads (`[rcu_sched]`, `[wasm-tickd]`, `[wasm-irqd/0]`, `[kdevtmpfs]`, etc.) in `ps` output (PASS).
