# Phase 33 — Test Results

## 1. Automated Unit & Differential Suite (`node --test`)
**Result:** **`41/41` passed (`0` failed, `0` skipped)** in `1,300 ms`:
- `tests/phase33/aot-differential.test.mjs`: `4/4` passed (`57` instructions, M-ext edge cases, bounds trap, `200` seeded PRNG trials, `ECALL` rejection).
- `tests/phase32/phase32-execution.test.mjs`: `5/5` passed.
- `tests/phase31/pwa-unit.test.mjs`: `4/4` passed.
- `tests/phase30/*.test.mjs`: `20/20` passed.
- `tests/runtime-foundations/*.test.js`: `3/3` suites (`19` sub-checks) passed.
- `tests/boot-preflight.test.js`, `tests/cryptographic-integrity.test.js`, `tests/manifest-validation.test.js`: `3/3` passed.

## 2. Build & Syntax Verification
- `tsc && vite build`: **PASS (`3.39 s`)**
- `node --check` (`linux.js`, `linux-worker.js`): **PASS**

## 3. Live Browser Qualification (`six-distro-qualification.mjs`)
- **`4/6` PASS:** `ubuntu-kde-epiphany`, `opensuse-tumbleweed-kde`, `fedora-kde`, `alpine-kde` (`rw=true`, `webgpu/vrend`).
- **`2/6` DEGRADED:** `debian-firefox` (`53,533 ms`, `56.50 FPS`), `arch-kde` (`100,743 ms`, `26.75 FPS`) — both booted to full KDE desktop on `webgpu/vrend`, but their `15 s` serial TTY `/tmp` R/W probe returned empty.
