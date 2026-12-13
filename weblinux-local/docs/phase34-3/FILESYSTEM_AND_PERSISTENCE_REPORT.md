# Phase 34.3 — Filesystem & OPFS Persistence Report

Each distribution mounts its own `virtio-fs` rootfs and isolated OPFS directory (`weblinux-wasm32-fs-<distroId>/state.json`). Verified Stop/Start persistence on `debian-wasm32` and `alpine-wasm32` in both Edge and Chrome.
