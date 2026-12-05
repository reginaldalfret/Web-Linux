# Phase 31 — OPFS & Storage Report

## 1. Storage & Persistence Integration

[`apps/web/src/runtime/usePwaManager.ts`](../../apps/web/src/runtime/usePwaManager.ts) integrates browser storage telemetry and persistence requests without altering `OpfsDurability.ts` or `disk-worker.js` block formats:

- Queries `navigator.storage.estimate()` for `usageBytes`, `quotaBytes`, and `availableBytes`.
- Queries `navigator.storage.persisted()` and provides `requestPersistence()` (`navigator.storage.persist()`).
- Enumerates OPFS files (`navigator.storage.getDirectory()`) to compute `opfsDiskBytes` and `opfsDiskFiles`.
- Computes `lowStorageWarning` when available quota drops below safety thresholds.

## 2. Live E2E Measurements (Microsoft Edge)

Recorded in `D:\weblinux-disks\phase31-pwa\PHASE31-E2E-RESULTS.json`:
- **Initial clean profile:** `quotaBytes = 10,737,418,240` (`10 GiB`), `usageBytes = 0`.
- **After Debian boot + runtime caching:** `usageBytes = 932,093,214` (`~888.9 MiB`), `quotaBytes = 11,669,511,454` (`~10.87 GiB`), `availableBytes = 10,737,418,240`, `lowStorageWarning = false`.
- **OPFS durability unit tests:** All Phase 1 (`opfs-durability.test.js`), Phase 2 (`OpfsDurability` in `tests/phase30/`), and Phase 3 (`cow-rootfs.test.js`) tests continued passing `100%` unchanged.
