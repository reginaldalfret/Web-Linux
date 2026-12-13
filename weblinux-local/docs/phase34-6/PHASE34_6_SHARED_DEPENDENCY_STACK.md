# Shared C Dependency Stack Report

**Phase:** 34.6 — Complete Six Linux Distribution Ecosystems
**Branch:** `phase-34.6-distribution-ecosystem-completion`
**Timestamp:** 2026-12-12T09:19:52.860Z

## Built Static Libraries
### Both `musl` and `glibc` Sysroots
- OpenSSL 3.3.2 (`libcrypto.a` 11M, `libssl.a` 2.4M)
- zlib 1.3.2
- bzip2 1.0.8 (`libbz2.a`)
- xz 5.6.2 (`liblzma.a`)
- zstd 1.5.6 (`libzstd.a`)
- sqlite 3.46.1 (`libsqlite3.a`)
- popt 1.19 (`libpopt.a`)

### `glibc` Extras
- libmd 1.1.0 (`libmd.a` 315K)
- libarchive 3.7.7 (`libarchive.a`, rebuilt `--without-zstd`)
- lua 5.4.7 (`liblua.a` 691K)
- readline 8.2 (`libreadline.a`)
- file/libmagic 5.45 (`libmagic.a` 958K + `magic.h`)
