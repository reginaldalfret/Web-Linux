# RISC-V Demotion Report

All six `*-wasm32` profiles execute userspace and Linux 6.12 kernel natively in WebAssembly (`wasm32-hwjs`) with zero RISC-V emulation. Legacy `riscv64` KDE profiles remain preserved behind the explicit architecture toggle.
