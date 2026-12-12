# Phase 34.7.1 — Six-Distribution Qualification Report

Source data: `docs/phase34-7-1/six-distro-e2e-results.json`.

All 6 pruned `wasm32` distributions booted to `shell-ready` in both **Microsoft Edge** and **Google Chrome** with **0 page errors**, verified `uname -s`, `python3 --version`, `git --version`, native package managers (`dpkg`, `pacman`, `rpm`, `apk`), `weblinux-verify /usr/bin/weblinux-verify` (`WEBLINUX_VERIFY_OK`), and confirmed absence of `/bin/busybox`, `/usr/bin/weblinux-info`, `/usr/bin/rust-wasm32-smoke`, and `/usr/bin/weblinux-rust-bench`.

| Distribution | Edge Shell-Ready | Chrome Shell-Ready | Edge Status | Chrome Status |
|---|---:|---:|---|---|
| `debian-wasm32` | 3,825 ms | 3,063 ms | PASS | PASS |
| `ubuntu-wasm32` | 3,458 ms | 2,498 ms | PASS | PASS |
| `arch-wasm32` | 3,059 ms | 2,307 ms | PASS | PASS |
| `opensuse-wasm32` | 2,568 ms | 2,517 ms | PASS | PASS |
| `fedora-wasm32` | 2,805 ms | 2,427 ms | PASS | PASS |
| `alpine-wasm32` | 2,212 ms | 2,411 ms | PASS | PASS |
