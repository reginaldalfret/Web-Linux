# Qt Platform Integration

- **Target QPA:** `qtwayland` / `wayland-egl` or `linuxfb` over HardwareJS `wasm_drmfb` (`/dev/fb0`, `/dev/dri/card0`) + `virtio-input` (`/dev/input/event0`).
- **Status:** **NOT IMPLEMENTED** (Qt 6 itself is not yet built; underlying `/dev/fb0`, `/dev/dri/card0`, `/dev/input/event0`, and `AF_UNIX` Wayland socket IPC are **PASS**).
