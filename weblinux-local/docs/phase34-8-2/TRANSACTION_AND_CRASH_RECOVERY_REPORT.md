# Transaction and Crash Recovery Report

- **Write Lifecycle (`guest-storage-worker.js`):**
  1. Write `wal.log` (`{ inProgress: true, targetSlot, generation: nextGen }`).
  2. Serialize payload + IEEE 802.3 CRC32 and write + `flush()` to inactive slot (`slot-a.json` or `slot-b.json`).
  3. Update `active-slot.json` pointer.
  4. Clear `wal.log` (`inProgress: false`).
- **Crash Recovery (`selectRecoverySlot` in `PersistentGuestStorage.ts` & `tests/phase34-8-2/persistent-guest-fs.test.mjs`):**
  - If an interrupted/corrupted write damages generation `G+1` in one slot, recovery validates both slots' CRC32 and deterministically rolls back (`recovered_rollback`) to the intact generation `G` slot.
