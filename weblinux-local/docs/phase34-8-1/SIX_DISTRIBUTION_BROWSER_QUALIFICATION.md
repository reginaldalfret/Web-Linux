# Six-Distribution Browser Qualification Report

Source: `docs/phase34-8-1/results/six-distros-and-perf.json` (`next start -p 3103`).

All 6 distributions booted Linux `6.12.0-wasm32-v0.1`, reached `shell-ready`, verified `uname -a`, `python3 --version`, `git --version`, native package manager (`dpkg`, `pacman`, `rpm`, `apk`), `weblinux-verify /usr/bin/weblinux-verify` (`WEBLINUX_VERIFY_OK`), and confirmed absence of `/bin/busybox` and `/usr/bin/busybox`.

| Distribution | Edge Shell-Ready | Chrome Shell-Ready | Edge Result | Chrome Result |
|---|---:|---:|---|---|
| `debian-wasm32` | 3,442 ms | 3,102 ms | PASS | PASS |
| `ubuntu-wasm32` | 2,739 ms | 1,998 ms | PASS | PASS |
| `arch-wasm32` | 2,217 ms | 2,035 ms | PASS | PASS |
| `opensuse-wasm32` | 2,319 ms | 2,220 ms | PASS | PASS |
| `fedora-wasm32` | 2,265 ms | 2,099 ms | PASS | PASS |
| `alpine-wasm32` | 2,114 ms | 1,984 ms | PASS | PASS |

**Page Errors:** `0` in Edge, `0` in Chrome.
