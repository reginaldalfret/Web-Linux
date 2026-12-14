# GPU and WebGL2 Integration

- **Enabled in `apps/web/public/wasm32-provider.js`:** `framebuffer: { width: 1280, height: 720, maxWidth: 1920, maxHeight: 1080 }` (`wasm_drmfb`) and `virtioInput: { absolutePointer: true }`.
- **Verified in Guest:** `/dev/fb0` (`1057x796` 32bpp `mmap`) and `/dev/dri/card0` (`open` errno 0).
- **HardwareJS `glRemote` (WebGL2):** Present in `hardware.js`; wiring Mesa/VirGL `glRemote` transport into `wasm32-provider.js` remains **NOT IMPLEMENTED** pending Mesa/libdrm port.
