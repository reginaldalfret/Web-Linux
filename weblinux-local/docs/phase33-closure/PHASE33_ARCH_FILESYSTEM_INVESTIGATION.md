# Phase 33.1 — Arch Filesystem Investigation

**Diagnostic Suite:** [`tests/phase33-closure/guest-filesystem-qualification.mjs`](../../tests/phase33-closure/guest-filesystem-qualification.mjs)  
**Raw Evidence:** `D:\weblinux-disks\phase33-closure\fs-arch-kde.json`, `qual-arch-kde.json`

## 1. Root Cause of Phase 33 `DEGRADED` / `COMMAND_TIMEOUT`
- `fs-arch-kde.json` captured two exact causes:
  1. **Serial `N_TTY` line truncation:** A `~500`-char combined one-liner truncated at `; echo __`, preventing the `__rc..._` exit marker from running.
  2. **`vfork()` on `wasm64_nommu`:** Subshell command substitution (`r1=$(cat ...)`) printed `vfork() is not implemented yet, use clone() instead!` inside BusyBox/Arch `sh`.

## 2. Fix & Independent Validation
- Serialized `WasmLinuxAdapter.runCommand()` via `commandQueue` and ran short (`< 140`-char), `vfork`-free commands targeting `/arch/tmp`.
- **Result:** `arch-kde` achieved **`PASS`** (`category=PASS`, `boot=98,443 ms`, `28.03 FPS`, `p50=16.67 ms`, `rw=true`, `shutdown=3,951 ms`).
