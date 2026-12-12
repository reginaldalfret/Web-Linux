# Browser E2E Qualification Report (Edge & Chrome)

**Phase:** 34.7 — Rust Toolchain Integration for Linux wasm32
**Branch:** `phase-34.7-rust-wasm32-linux-toolchain`
**Timestamp:** 2026-12-12T11:28:16.700Z

## Microsoft Edge
| Distro | libc | Shell Ready | no_std | alloc | std | FFI | Utilities |
|---|---|---:|---|---|---|---|---|
| `debian-wasm32` | `glibc` | 4227 ms | PASS | PASS | PASS | PASS | PASS |
| `ubuntu-wasm32` | `glibc` | 2280 ms | PASS | PASS | PASS | PASS | PASS |
| `arch-wasm32` | `glibc` | 2388 ms | PASS | PASS | PASS | PASS | PASS |
| `fedora-wasm32` | `glibc` | 2135 ms | PASS | PASS | PASS | PASS | PASS |
| `opensuse-wasm32` | `glibc` | 1852 ms | PASS | PASS | PASS | PASS | PASS |
| `alpine-wasm32` | `musl` | 2037 ms | PASS | PASS | PASS | PASS | PASS |

## Google Chrome
| Distro | libc | Shell Ready | no_std | alloc | std | FFI | Utilities |
|---|---|---:|---|---|---|---|---|
| `debian-wasm32` | `glibc` | 3178 ms | PASS | PASS | PASS | PASS | PASS |
| `ubuntu-wasm32` | `glibc` | 1862 ms | PASS | PASS | PASS | PASS | PASS |
| `arch-wasm32` | `glibc` | 1926 ms | PASS | PASS | PASS | PASS | PASS |
| `fedora-wasm32` | `glibc` | 1974 ms | PASS | PASS | PASS | PASS | PASS |
| `opensuse-wasm32` | `glibc` | 2040 ms | PASS | PASS | PASS | PASS | PASS |
| `alpine-wasm32` | `musl` | 1758 ms | PASS | PASS | PASS | PASS | PASS |

- Page errors: Edge `0`, Chrome `0`.
- OPFS reload persistence on Debian Edge: `true`.
