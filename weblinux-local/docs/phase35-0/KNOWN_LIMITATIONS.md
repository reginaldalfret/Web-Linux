# Known Limitations

1. **Qt 6, KDE Frameworks 6, Plasma 6 (`plasmashell`), Konsole, and Dolphin** are **NOT IMPLEMENTED** in this phase because ~50–100 upstream C++/CMake/Meson dependencies (`wayland`, `libxkbcommon`, `dbus`, `freetype`, `fontconfig`, `mesa`/`libdrm`, `qt6`, `kf6`, `plasma-workspace`) are not yet downloaded or cross-compiled for `wasm32-hwjs-linux-{gnu,musl}`.
2. **`Screen (0:0)` Scanout Retention:** `fbcon` holds `/dev/fb0` when `p350-wayland-compositor` exits after committing; a persistent Wayland compositor daemon holding `KD_GRAPHICS` on VT/fb0 is required for sustained visual rendering.
3. **WebGL2 `glRemote` Bridge:** `hardware.js` includes `glRemote`, but guest Mesa/VirGL integration is not yet wired.
