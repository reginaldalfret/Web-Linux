# Persistent Guest Filesystem Architecture

## Selected Architecture: HardwareJS `virtio_fs` Overlay Proxy + Dedicated OPFS A/B Worker
1. **Immutable Base Rootfs (`He` / `memory-guest-root`):** Each distribution boots from its verified `rootfs.json` + `blob` image without mutating the base image.
2. **Writable Overlay Proxy (`kn` in `apps/web/public/wasm32-provider.js`):** Intercepts `virtio_fs` operations (`getattr`, `lookup`, `readdir`, `readlink`, `mkdir`, `symlink`, `unlink`, `rename`, `create`, `write`, `setattr`, `fsync`) on `/home`, `/root`, `/etc`, `/var`, `/opt`, and `/usr/local`, tracking both modified/created entries and persistent deletion whiteouts.
3. **Dedicated OPFS Storage Worker (`apps/web/public/guest-storage-worker.js`):** Persists each distribution's overlay + whiteouts into `OPFS/weblinux/guest-storage/distributions/<distroId>/` using `FileSystemSyncAccessHandle` (with `createWritable` fallback), dual-slot A/B atomic commits (`slot-a.json`, `slot-b.json`), WAL intent tracking (`wal.log`), and IEEE 802.3 CRC32 verification (`runtime/storage/PersistentGuestStorage.ts`).
