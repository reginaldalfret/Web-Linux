# Qt 6 wasm32 Port Status

- **C++20 Prerequisite:** **Completed** — `libc++.a`, `libc++abi.a`, and `libc++experimental.a` built and staged for both `wasm32-hwjs-linux-gnu` and `wasm32-hwjs-linux-musl`, and verified in-guest (`p350-cxx-probe`).
- **Qt 6 Modules (`QtCore`, `QtGui`, `QtWidgets`, `QtDBus`, `QtQml`, `QtQuick`, `QtWayland`):** **NOT IMPLEMENTED / BLOCKED** — upstream Qt 6 source tarballs and transitive dependencies (`libffi`, `expat`, `dbus`, `wayland`, `libxkbcommon`, `freetype`, `fontconfig`, `harfbuzz`, `libpng`, `mesa`) are not present in `/root/brintos-build/pkgs/` and require a dedicated multi-hour cross-compilation pipeline.
