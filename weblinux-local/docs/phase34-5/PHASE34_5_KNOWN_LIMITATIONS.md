# Known Limitations

- Browser-internal V8 TurboFan/Liftoff compiled machine code cache is managed by the browser engine and cannot be directly serialized by JS.
- Distro package managers (`apk-tools`, `apt`, `pacman`, `dnf`, `zypper`) and `musl` CPython remain `BLOCKED` from Phase 34.4.
