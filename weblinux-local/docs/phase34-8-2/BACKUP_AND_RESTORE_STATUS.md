# Backup and Restore Status

- **Implemented & Unit-Tested (`runtime/storage/PersistentGuestStorage.ts`):**
  - `createGuestBackup(distroId, entries, whiteouts)` produces a `weblinux-guest-backup-v2` JSON bundle with IEEE 802.3 CRC32 checksum.
  - `verifyGuestBackup(bundle, targetDistroId)` enforces both checksum integrity and distribution namespace matching (preventing a Debian/Ubuntu backup from overwriting Alpine), verified in `tests/phase34-8-2/persistent-guest-fs.test.mjs`.
- **Browser UI Status:** Existing `BackupRestore` view (`/backup`) remains preserved; direct v2 OPFS slot export/import UI wiring is left out of production UI changes to preserve zero UI/UX regression.
