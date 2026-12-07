# Phase 34.1 — License & Compliance Audit

| Component | Upstream Repository | Observed License |
| --- | --- | --- |
| `brintium` | `gitlab.com/brintos/toolchain/brintium` | GPL-2.0 (`package.json`) |
| `hwjs-cc` | `gitlab.com/brintos/toolchain/hwjs-cc` | GPL-2.0 (`package.json`) |
| `llvm-project` (fork) | `gitlab.com/brintos/toolchain/llvm-project` | Apache-2.0 WITH LLVM-exception |
| `linux` (`arch/wasm32`) | `gitlab.com/brintos/packages/modified/linux` | GPL-2.0 |
| `musl` (overlay) | `gitlab.com/brintos/toolchain/musl` | MIT |
| `busybox` (1.37.0) | `gitlab.com/brintos/packages/unmodified/busybox` | GPL-2.0 |
| `hardwarejs` | `gitlab.com/brintos/hardwarejs` | No top-level `LICENSE` file in upstream repo (reference inspection only) |

- No Emscripten, Binaryen Asyncify, or JSPI substitution was performed; GPL-2.0 kernel/userspace binaries are kept out of the git working tree (`D:\weblinux-disks\phase34-1-artifacts\`).
