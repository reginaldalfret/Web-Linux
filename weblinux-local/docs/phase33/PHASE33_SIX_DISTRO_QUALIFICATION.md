# Phase 33 — Six-Distribution Qualification Report

**Harness:** [`tests/phase33/six-distro-qualification.mjs`](../../tests/phase33/six-distro-qualification.mjs) | **Browser:** Microsoft Edge (`1600x906`)

| Distribution | Status | Boot Time | P50 / P95 Frame | Measured FPS | FS R/W Probe | Backend / Exec | Shutdown |
|---|---|---|---|---|---|---|---|
| `debian-firefox` | **DEGRADED** | `53,533 ms` | `16.67` / `16.94 ms` | `56.50` | `false` (empty TTY) | `webgpu` / `vrend` | `4,950 ms` |
| `ubuntu-kde-epiphany` | **PASS** | `108,330 ms` | `99.94` / `483.16 ms` | `7.11` (`29.21` diag) | `true` | `webgpu` / `vrend` | `5,775 ms` |
| `arch-kde` | **DEGRADED** | `100,743 ms` | `16.67 ms` | `26.75` | `false` (empty TTY) | `webgpu` / `vrend` | Clean |
| `opensuse-tumbleweed-kde` | **PASS** | `183,563 ms` | `33.31` / `266.63 ms` | `12.65` (`58.89` diag) | `true` | `webgpu` / `vrend` | `5,688 ms` |
| `fedora-kde` | **PASS** | `124,652 ms` | `16.67` / `133.38 ms` | `34.63` | `true` | `webgpu` / `vrend` | `8,669 ms` |
| `alpine-kde` | **PASS** | `158,555 ms` | `16.67` / `150.01 ms` | `29.38` | `true` | `webgpu` / `vrend` | `6,747 ms` |

**Summary:** `4/6` **PASS** (`ubuntu`, `opensuse`, `fedora`, `alpine`), `2/6` **DEGRADED** (`debian`, `arch` booted to full KDE desktop at `16.67 ms` P50, but their `15 s` serial TTY `/tmp` R/W probe returned empty).
