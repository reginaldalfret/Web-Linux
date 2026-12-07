# Phase 33.1 — Debian Filesystem Investigation

**Diagnostic Suite:** [`tests/phase33-closure/guest-filesystem-qualification.mjs`](../../tests/phase33-closure/guest-filesystem-qualification.mjs)  
**Raw Evidence:** `D:\weblinux-disks\phase33-closure\fs-debian-firefox.json`, `qual-debian-firefox.json`

## 1. Root Cause of Phase 33 `DEGRADED` Result
- Reproducing with `guest-filesystem-qualification.mjs` immediately classified Debian's earlier failure as **`TTY_CAPTURE_FAILURE`** (`rc: 0`, `timedOut: false`, `ms: 1041`, `stdout: ""`) — **not** a filesystem failure.
- Concurrent `runCommand()` overlap on `/dev/console` (e.g. `65,000 ms` post-boot script) and chroot wrapper output handling caused empty `stdout` capture even when the guest executed cleanly (`rc: 0`).

## 2. Fix & Independent Validation
- Added FIFO `commandQueue` serialization in [`WasmLinuxAdapter.ts`](../../runtime/adapters/WasmLinuxAdapter.ts) and verified short, `vfork`-free `/debian/tmp` lifecycle steps (`mkdir`, `printf`, `grep -qx`, `mv`, `cp`, `rm`, `rmdir`).
- **Result:** `debian-firefox` achieved **`PASS`** (`category=PASS`, `boot=56,321 ms`, `40.09 FPS`, `p50=16.67 ms`, `rw=true`, `shutdown=2,980 ms`).
