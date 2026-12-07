# Phase 33.1 — Six-Distribution Final Qualification

**Harness:** [`tests/phase33/six-distro-qualification.mjs`](../../tests/phase33/six-distro-qualification.mjs) + [`guest-filesystem-qualification.mjs`](../../tests/phase33-closure/guest-filesystem-qualification.mjs)  
**Browser:** Microsoft Edge (`1600x906`)

| Distribution | Status | Boot Time | Wayland | Panel Ready | P50 / P95 Frame | FPS | FS R/W | GPU | Shutdown |
|---|---|---:|---:|---:|---|---:|---|---|---:|
| `debian-firefox` | **PASS** | `56,321 ms` | `25,241 ms` | `56,071 ms` | `16.67` / `83.32 ms` | `40.09` | `PASS` | `webgpu/vrend` | `2,980 ms` |
| `ubuntu-kde-epiphany` | **PASS** | `80,499 ms` | `17,663 ms` | `80,177 ms` | `33.29` / `250.04 ms` | `13.77` | `PASS` | `webgpu/vrend` | `2,306 ms` |
| `arch-kde` | **PASS** | `98,443 ms` | `20,188 ms` | `98,172 ms` | `16.67` / `133.26 ms` | `28.03` | `PASS` | `webgpu/vrend` | `3,951 ms` |
| `opensuse-tumbleweed-kde` | **PASS** | `165,156 ms` | `25,312 ms` | `164,803 ms` | `16.68` / `183.28 ms` | `29.88` | `PASS` | `webgpu/vrend` | `5,616 ms` |
| `fedora-kde` | **PASS** | `130,445 ms` | `20,137 ms` | `130,143 ms` | `16.67` / `50.02 ms` | `39.52` | `PASS` | `webgpu/vrend` | `9,103 ms` |
| `alpine-kde` | **PASS** | `165,848 ms` | `17,661 ms` | `165,584 ms` | `16.67` / `16.78 ms` | `44.38` | `PASS` | `webgpu/vrend` | `6,653 ms` |

**Result:** **`6/6` PASS** — every distribution booted to interactive KDE, rendered on `webgpu/vrend`, passed the full `/tmp` create/write/read/rename/copy/delete lifecycle, and shut down cleanly.
