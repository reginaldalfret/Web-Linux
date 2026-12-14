# Security and Isolation

- Preserved `COOP: same-origin`, `COEP: require-corp`, `CORP: cross-origin`, hardened `/disk/[...path]/route.ts`, OPFS A/B-slot per-distro isolation, and `weblinux-verify` across all 6 distributions.
- No RISC-V JIT, Emscripten, or remote server execution was introduced into the `wasm32` desktop foundation.
