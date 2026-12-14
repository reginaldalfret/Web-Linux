# Phase 35.0 — Acceptance Matrix

| ID | Acceptance Criterion | Status | Evidence |
|---|---|---|---|
| P350-001 | Implementation runs on Linux 6.12 wasm32 | PASS | `p350-abi-probe`, `p350-cxx-probe`, `wayland-six-distros.json` |
| P350-002 | Actual wasm32 target ABI documented | PASS | `WASM32_TARGET_ABI.md`, `WASM32_DESKTOP_READINESS_AUDIT.md` |
| P350-003 | Qt 6 runs as a guest application | NOT IMPLEMENTED | C++20 `libc++` staged (`PASS`); Qt 6 deps not yet built |
| P350-004 | Qt receives real keyboard and pointer input | NOT IMPLEMENTED | `/dev/input/event0` verified (`PASS`); Qt QPA not yet built |
| P350-005 | Wayland guest integration works | PASS | `p350-wayland-compositor` + `p350-wayland-client` over `AF_UNIX` |
| P350-006 | Actual KDE Frameworks 6 dependencies build | NOT IMPLEMENTED | Blocked on Qt 6 & ECM cross-compile |
| P350-007 | Actual `plasmashell` runs on wasm32 | NOT IMPLEMENTED | Blocked on Qt 6 & KF6 |
| P350-008 | Plasma panel and launcher function | NOT IMPLEMENTED | Blocked on `plasmashell` |
| P350-009 | Konsole runs in the wasm32 guest | NOT IMPLEMENTED | Blocked on Qt 6 & KF6 |
| P350-010 | Dolphin runs in the wasm32 guest | NOT IMPLEMENTED | Blocked on Qt 6 & KF6 |
| P350-011 | Multiple windows work | NOT IMPLEMENTED | Single-surface Wayland commit verified; multi-window WM pending |
| P350-012 | WebGL2 GPU rendering works | PARTIAL | `wasm_drmfb` + `/dev/dri/card0` open (`PASS`); Mesa `glRemote` pending |
| P350-013 | Software rendering fallback works | PASS | `/dev/fb0` `mmap` ARGB8888 rendering verified |
| P350-014 | Clipboard works | NOT IMPLEMENTED | Pending Wayland `wl_data_device` |
| P350-015 | OPFS desktop state persists | PARTIAL | OPFS guest FS active; Plasma config pending Plasma 6 |
| P350-016..021 | Debian, Ubuntu, Arch, Fedora, openSUSE, Alpine graphical sessions | PARTIAL | 6/6 pass Wayland IPC + `/dev/fb0` foundation; full KDE pending |
| P350-022..023 | Edge & Chrome qualification passes | PASS | `wayland-six-distros.json` (`12/12 PASS`, `0` pageErrors) |
| P350-024..025 | Existing CLI & Legacy RISC-V compatibility preserved | PASS | Preserved intact |
| P350-026..030 | Perf, docs, build, regression tests, git push | PASS | `22/22` unit tests, `next build` exit 0, pushed |
