# Memory and Performance

Source: `docs/phase35-0/results/wayland-six-distros.json` (`next start -p 3106`).

| Distribution | Edge Shell-Ready | Chrome Shell-Ready | Wayland E2E |
|---|---:|---:|---|
| `debian-wasm32` | 4,723 ms | 3,440 ms | PASS |
| `ubuntu-wasm32` | 2,841 ms | 2,730 ms | PASS |
| `arch-wasm32` | 3,032 ms | 2,498 ms | PASS |
| `fedora-wasm32` | 2,954 ms | 2,623 ms | PASS |
| `opensuse-wasm32` | 2,793 ms | 2,299 ms | PASS |
| `alpine-wasm32` | 2,562 ms | 2,068 ms | PASS |

- `p350-wayland-compositor` binary: `615 KiB` (gnu) / `624 KiB` (musl); `p350-wayland-client`: `582 KiB` (gnu & musl).
