# Phase 32 — Six-Distribution Compatibility Report

**Branch:** `phase-32-native-execution`  
**Browser:** Microsoft Edge (`1600x906`) against `http://localhost:3000/`  
**Harness:** `phase30-benchmark.js --distro <id> --label phase32 --out D:\weblinux-disks\phase32-native-execution\<id>.json --skip-apps`

## 1. Qualification Matrix

| Distribution | Status | Shell Ready | Wayland Active | Desktop Usable | Backend / Exec | JIT Hits / Compiles | Shutdown |
|---|---|---|---|---|---|---|---|
| `debian-firefox` | **PASS (`ok`)** | `3,324 ms` | `28,248 ms` | `59,719 ms` | `webgpu` / `vrend` | `2,039` / `2,932` | `3,150 ms` |
| `ubuntu-kde-epiphany` | **PASS (`ok`)** | `2,780 ms` | `16,906 ms` | `93,018 ms` | `webgpu` / `vrend` | `4,746` / `11,603` | `6,415 ms` |
| `arch-kde` | **PASS (`ok`)** | `3,058 ms` | `20,418 ms` | `90,573 ms` | `webgpu` / `vrend` | `7,309` / `13,576` | `5,853 ms` |
| `fedora-kde` | **PASS (`ok`)** | `3,391 ms` | `21,739 ms` | `191,529 ms` | `webgpu` / `vrend` | `6,236` / `16,009` | `5,719 ms` |
| `alpine-kde` | **PASS (`ok`)** | `3,207 ms` | `19,460 ms` | `158,820 ms` | `webgpu` / `vrend` | `13,094` / `18,265` | `6,906 ms` |
| `opensuse-tumbleweed-kde` | **TIMEOUT** | — | Reached (`waylandActive=true`) | Timed out >260s after `180s` (`frames=8090`, `rendered=true`) | `webgpu` / `vrend` | — | Timed out |

## 2. Notes

- `5/6` distributions completed full boot, frame measurement, JIT telemetry, and clean shutdown (`status=ok`).
- `opensuse-tumbleweed-kde` reached `waylandActive=true`, `rvActive=true`, `frames=8090`, and `rendered=true` at `180 s`, but timed out in `phase30-benchmark.js` before `panelReady`/`guestReady` resolved.
