# OPFS Storage Engine Implementation

- **TypeScript Engine:** `runtime/storage/PersistentGuestStorage.ts` (`computeSlotCrc32`, `verifySlotPayload`, `selectRecoverySlot`, `validateDistroId`, `validateGuestPath`, `createGuestBackup`, `verifyGuestBackup`).
- **OPFS Worker:** `apps/web/public/guest-storage-worker.js` manages `OPFS/weblinux/guest-storage/distributions/<distroId>/` with `createSyncAccessHandle()` + `flush()` (falling back to `createWritable()`), WAL logging, A/B slot rotation, and automatic migration from legacy `weblinux-wasm32-fs-<distroId>/state.json`.
- **Browser Lifecycle:** `wasm32-provider.js` commits on `25ms` debounce, immediately on `fsync` and `flushPersist()`, and `wasm32-host.html` flushes on `pagehide` and `teardown`.
