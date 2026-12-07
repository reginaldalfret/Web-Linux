# Phase 34.3 — Debian wasm32 Report

- **libc:** `glibc 2.43` | **Shell:** GNU Bash 5.2 | **BusyBox:** None
- **Verified:** Booted in Edge (`2,821 ms`) & Chrome (`2,235 ms`), `ID=debian`, `GNU coreutils 9.5`, `GNU tar 1.35`, OPFS persistence across Stop/Start (**PASS**).
- **Blocked:** Live `apt`/`dpkg` binaries (metadata/sources staged only).
