# Input, Clipboard and Audio Report

- **Virtio Input:** `virtioInput: { absolutePointer: true }` enabled in `apps/web/public/wasm32-provider.js`; `/dev/input/event0` verified openable (`errno=0`) inside `debian-wasm32`.
- **Clipboard & Audio:** `wl_data_device` clipboard bridge and `virtioSound` routing for `wasm32` desktop apps remain **NOT IMPLEMENTED** pending Wayland seat/Qt6 integration.
