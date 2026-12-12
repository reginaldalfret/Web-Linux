# Rootfs Repack & Zero-BusyBox Audit

**Phase:** 34.6 — Complete Six Linux Distribution Ecosystems
**Branch:** `phase-34.6-distribution-ecosystem-completion`
**Timestamp:** 2026-12-12T09:19:52.860Z

## Repack Summary
All six rootfs bundles were repacked via `scripts/repack-wasm32-distros-p346.mjs` with `hasBusyBox: false` and zero `/dev`, `/proc`, `/sys`, `/tmp` entries.

| Distribution | libc | Entries | Blob Size | hasBusyBox |
|---|---|---:|---:|---|
| `debian-wasm32` | `glibc 2.43` | 780 | 79.12 MiB | `false` |
| `ubuntu-wasm32` | `glibc 2.43` | 780 | 79.12 MiB | `false` |
| `arch-wasm32` | `glibc 2.43` | 772 | 83.94 MiB | `false` |
| `fedora-wasm32` | `glibc 2.43` | 778 | 99.6 MiB | `false` |
| `opensuse-wasm32` | `glibc 2.43` | 777 | 99.6 MiB | `false` |
| `alpine-wasm32` | `musl 1.2.5` | 783 | 89.34 MiB | `false` |
