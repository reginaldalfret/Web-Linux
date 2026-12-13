# Filesystem Semantics Report

Verified in `debian-wasm32` across hard browser reload in both **Microsoft Edge** and **Google Chrome** (`docs/phase34-8-2/results/persistence-e2e.json`):
- **Directory creation:** `mkdir -p /home/weblinux/persistence-test` persisted.
- **File create, write, append, read:** `old.txt` (`line1\n` + `line2\n`) persisted.
- **Rename (`mv`):** `old.txt` -> `renamed.txt` persisted (`old.txt` absent, `renamed.txt` contains `line1`/`line2`).
- **Symlink (`ln -s`):** `os-link.txt` -> `/home/weblinux/persistence-test/os.txt` persisted and resolved to `DEBIAN_DATA_001`.
- **Binary 64 KiB file:** `bin64k.dat` (`65536` bytes) persisted intact.
- **Deletion & whiteouts (`rm -f`):** `to_delete.txt` stayed deleted across reload.
