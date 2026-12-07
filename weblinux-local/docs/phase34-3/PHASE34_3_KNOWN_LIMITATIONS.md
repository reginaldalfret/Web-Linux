# Phase 34.3 — Known Limitations

1. Native package-manager binaries (`apt/dpkg`, `pacman`, `dnf/rpm`, `zypper`, `apk`), `python3`, `git`, and `grep-3.11` require additional cross-compile ports.
2. `systemd` / `OpenRC` PID 1 not yet enabled; distributions boot to GNU Bash 5.2 (`init=/bin/bash`).
3. CLI-only on wasm32 until Wayland/KDE Plasma is ported to wasm32.
