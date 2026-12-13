# Phase 34.4 Known Limitations

- Native distribution package managers (`apk-tools`, `apt/dpkg`, `pacman`, `dnf/rpm`, `zypper/rpm`) are `BLOCKED` due to missing OpenSSL/Meson/C++ dependency stacks and disabled guest networking.
- Full `systemd` service management is `BLOCKED`; `weblinux-init` provides lightweight C PID 1 mounting, signal forwarding, and zombie reaping.
- `musl` CPython 3.12.7 build was still linking at report generation time; `alpine-wasm32` currently ships `git 2.47.1` + all GNU utilities without `python3`.
