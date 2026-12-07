# Phase 33.1 — Performance Stability Comparison

| Distribution | Phase 32 Boot | Phase 33 Initial Boot | Phase 33.1 Closure Boot | Phase 33.1 FPS / P50 |
|---|---:|---:|---:|---|
| `debian-firefox` | `59,719 ms` | `53,533 ms` (`DEGRADED`) | **`56,321 ms` (`PASS`)** | `40.09 FPS` / `16.67 ms` |
| `ubuntu-kde-epiphany` | `93,018 ms` | `108,330 ms` (`PASS`) | **`80,499 ms` (`PASS`, `-25.7%`)** | `13.77 FPS` / `33.29 ms` |
| `arch-kde` | `90,573 ms` | `100,743 ms` (`DEGRADED`) | **`98,443 ms` (`PASS`)** | `28.03 FPS` / `16.67 ms` |
| `opensuse-tumbleweed-kde` | Timeout (`>260s`) | `183,563 ms` (`PASS`) | **`165,156 ms` (`PASS`, `-10.0%`)** | `29.88 FPS` / `16.68 ms` |
| `fedora-kde` | `191,529 ms` | `124,652 ms` (`PASS`) | **`130,445 ms` (`PASS`)** | `39.52 FPS` / `16.67 ms` |
| `alpine-kde` | `158,820 ms` | `158,555 ms` (`PASS`) | **`165,848 ms` (`PASS`)** | `44.38 FPS` / `16.67 ms` |
