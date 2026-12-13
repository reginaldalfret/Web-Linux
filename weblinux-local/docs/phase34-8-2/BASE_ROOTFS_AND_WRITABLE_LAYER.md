# Base Rootfs and Writable Layer

- **Immutable Base:** `rootfs.json` and `blob` for all 6 distributions remain read-only; no base chunks are modified.
- **Writable Persistent Scope:** Directories, regular files, symlinks, file modes, mtimes, and deletion whiteouts under `/home`, `/root`, `/etc`, `/var`, `/opt`, and `/usr/local` are persisted per distribution and overlaid on top of the base rootfs at boot.
- **Explicit Boundary:** Ephemeral runtime mounts (`/proc`, `/sys`, `/dev`, `/tmp`, `/boot`) remain non-persistent per boot.
