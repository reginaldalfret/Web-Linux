# Phase 34.2 — OPFS Persistence Report

- **Storage Mechanism:** `wasm32-provider.js` snapshots `/home`, `/root`, and `/etc` from the `virtio-fs` `FsView` into OPFS (`navigator.storage.getDirectory()` → `weblinux-wasm32-fs/state.json`) on writes and `fsync` (`sync`), and hydrates them back into `FsView` prior to kernel mount on subsequent boots.
- **Isolation:** Uses `weblinux-wasm32-fs/state.json` separately from the 6 RISC-V ext4 OPFS images (`weblinux-*.img`), leaving existing distribution storage untouched.
- **Verified Acceptance Tests (Edge & Chrome):**
  - `mkdir -p /home/weblinux/phase34 && echo "WEBLINUX_PERSISTENCE_TEST_001" > /home/weblinux/phase34/persistence.txt && sync`
  - **Stop Linux → Start Linux:** `cat /home/weblinux/phase34/persistence.txt` → `WEBLINUX_PERSISTENCE_TEST_001` (**PASS** in Edge & Chrome)
  - **Hard Browser Refresh (`page.reload()`) → Launch:** `cat /home/weblinux/phase34/persistence.txt` → `WEBLINUX_PERSISTENCE_TEST_001` (**PASS** in Edge & Chrome)
