# Phase 34.7.1 — Production Rootfs Cleanup

Repacked via `scripts/repack-wasm32-distros-p3471.mjs` into `D:/weblinux-disks/wasm32-distros/<id>/{blob,rootfs.json}`.

| Distribution | libc | Artifacts Removed | Entries | Final Blob Size | Space Saved |
|---|---|---:|---:|---:|---:|
| `debian-wasm32` | `gnu` | 15 | 781 | 79.91 MiB | 4.26 MiB |
| `ubuntu-wasm32` | `gnu` | 15 | 781 | 79.91 MiB | 4.26 MiB |
| `arch-wasm32` | `gnu` | 15 | 773 | 84.73 MiB | 4.26 MiB |
| `fedora-wasm32` | `gnu` | 15 | 779 | 100.39 MiB | 4.26 MiB |
| `opensuse-wasm32` | `gnu` | 15 | 778 | 100.39 MiB | 4.26 MiB |
| `alpine-wasm32` | `musl` | 13 | 784 | 90.32 MiB | 6.48 MiB |
| **Total** | — | **88** | — | **535.65 MiB** | **27.78 MiB** |

All 6 bundles preserve `hasBusyBox: false`, GNU Bash 5.2, Coreutils, CPython 3.12.7, Git 2.47.1, native package managers, and `/usr/bin/weblinux-verify`.
