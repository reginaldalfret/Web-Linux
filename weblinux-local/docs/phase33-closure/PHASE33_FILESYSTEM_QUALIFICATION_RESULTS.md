# Phase 33.1 — Filesystem Qualification Results

All 6 distributions passed the full `/tmp` lifecycle (`mkdir -> write -> read/compare -> rename -> read/compare -> copy -> read/compare -> delete -> rmdir`) in `six-distro-qualification.mjs`:

| Distribution | `fsCategory` | `fsReadWriteOk` | Status |
|---|---|---|---|
| `debian-firefox` | `PASS` | `true` | **PASS** |
| `ubuntu-kde-epiphany` | `PASS` | `true` | **PASS** |
| `arch-kde` | `PASS` | `true` | **PASS** |
| `opensuse-tumbleweed-kde` | `PASS` | `true` | **PASS** |
| `fedora-kde` | `PASS` | `true` | **PASS** |
| `alpine-kde` | `PASS` | `true` | **PASS** |

OPFS durability, dual-slot CRC32 metadata recovery, and COW rootfs tests (`opfs-durability.test.js`, `cow-rootfs.test.js`, `range-disk.test.js`, `tests/phase30/`) all passed `100%`.
