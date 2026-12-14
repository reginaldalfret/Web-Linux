# Wayland Compositor Architecture

- **Implementation:** Native C++20 `wasm32` Wayland compositor (`tools/phase35-0/wayland/p350_wayland_compositor.cpp`) and client (`p350_wayland_client.cpp`) using `p350_wayland_proto.h`.
- **Transport & Rendering:** Separate guest processes communicate over `AF_UNIX` (`$XDG_RUNTIME_DIR/wayland-0`); the client allocates an ARGB8888 shared buffer and commits a `wl_surface`; the compositor writes pixels to `/dev/fb0` (`FBIOPUT_VSCREENINFO` + `FBIOPAN_DISPLAY`).
- **KWin Status:** `kwin_wayland` is **NOT IMPLEMENTED**; a custom lightweight `wasm32` Wayland server provides the verified IPC foundation.
