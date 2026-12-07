# Phase 34.1 — Desktop GUI Roadmap

- **Current Milestone:** CLI Linux 6.12 (`arch/wasm32`) + BusyBox `1.37.0` shell (`@hwjs:~#`) is operational in both Node/V8 and Microsoft Edge.
- **Next Integration Steps:**
  1. Stage `bash-5.2` + `coreutils-9.5` + `glibc` sysroot (when full desktop userspace is desired).
  2. Connect `hardwarejs` display slot / Virtio-GPU / `webgpu-remote` & `gl-remote` backends to WebLinux `apps/web` Wayland/KDE Plasma compositor surface.
  3. Preserve the existing 6 RISC-V distributions as production defaults while graduating `wasm-native` behind an opt-in selector.
