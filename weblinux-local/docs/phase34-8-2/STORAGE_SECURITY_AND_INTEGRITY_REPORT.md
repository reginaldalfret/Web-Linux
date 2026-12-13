# Storage Security and Integrity Report

- **Namespace & Path Validation (`PersistentGuestStorage.ts` & `guest-storage-worker.js`):** `VALID_DISTRO_RE` (`^[a-z0-9][a-z0-9._-]{1,63}$`) blocks traversal in `distroId`; `validateGuestPath` rejects relative paths, `..` segments, and NUL bytes.
- **Integrity Verification:** Every committed OPFS slot (`slot-a.json`, `slot-b.json`) carries an IEEE 802.3 CRC32 checksum verified on load (`verifySlot`), preventing corrupted or mismatched-distro payloads from loading.
- **Retained Guest Utility:** `/usr/bin/weblinux-verify` remains available inside all 6 distributions without adding unnecessary Rust dependencies.
