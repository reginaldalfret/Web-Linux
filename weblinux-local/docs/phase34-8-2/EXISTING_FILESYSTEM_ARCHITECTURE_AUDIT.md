# Existing Filesystem Architecture Audit

## Original Path & Persistence Gap
- Linux 6.12 `wasm32` mounts its root filesystem over HardwareJS `fs-tunnel` / `virtio_fs` (`apps/web/public/wasm32-provider.js`), backed in memory by `He` (`memory-guest-root`).
- Previously, `wasm32-provider.js` used a naive `state.json` writer (`An`) with a 150 ms debounce, direct `createWritable()` overwrite (no atomic A/B slots, no WAL, no CRC32), RAM-only `unlink` whiteouts (deleted base files reappeared on reload), no symlink persistence, no `rename` overlay support, and O(N^2) base64 encoding.
- As observed in Phase 34.8.1, fast `page.reload()` after shell writes lost uncommitted data before the 150 ms timer flushed.
