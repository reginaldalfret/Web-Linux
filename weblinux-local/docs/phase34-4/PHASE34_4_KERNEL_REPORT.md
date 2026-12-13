# Phase 34.4 Kernel Report

- **Kernel**: `vmlinux.wasm` (45,811,002 B, SHA-256 `3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540`).
- **Version**: `Linux 6.12.0-wasm32-v0.1-ga6a5c6a404d3`.
- **Exec & Signals**: Confirmed dynamic `dlopen`/`dlsym`, multi-process `fork`+`execve` for `git` and `python3`, and `weblinux-init` PID 1 zombie reaping.
