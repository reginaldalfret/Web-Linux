# Phase 34.4 Acceptance Matrix

| Gate | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| P34.4-01 | Dynamic linking (`dlopen`/`dlsym`/`dlclose`) on `musl 1.2.5` & `glibc 2.43` | PASS | `results/dynamic-linking-results.json` (`DLOPEN_OK sum=42`) |
| P34.4-02 | Standalone GNU utilities + zero BusyBox across 6 distros | PASS | `results/package-inventory.json`, `hasBusyBox: false` |
| P34.4-03 | Real C PID 1 init (`weblinux-init`) on `vmlinux.wasm` | PASS | `INIT_OK` + `/proc/version` as PID 1; full `systemd` `BLOCKED` |
| P34.4-04 | CPython 3.12.7 on `vmlinux.wasm` + Edge/Chrome | PASS | `results/python-git-pkgmgr-results.json` (5/5 `glibc` distros) |
| P34.4-05 | Git 2.47.1 on `vmlinux.wasm` + Edge/Chrome | PASS | `git init/add/commit/log` verified 6/6 distros in Edge & Chrome |
| P34.4-06 | Distro package managers (`apk-tools`, `apt/dpkg`, `pacman`, `dnf`, `zypper`) | BLOCKED | Exact dependency/compiler blockers in `results/python-git-pkgmgr-results.json` |
| P34.4-07 | Edge & Chrome E2E + OPFS Stop/Start & reload persistence | PASS | `results/browser-matrix-p344.json` (0 pageerrors) |
| P34.4-08 | Phase 30-34.4 unit/integration suite + `tsc && vite build` | PASS | 56/56 tests pass, `vite build` clean |

