# Package Compatibility Matrix

## Verified Working (`PASS`)
- `bash 5.2`, `coreutils 9.5`, `grep 3.11`, `sed 4.9`, `gawk 5.3.0`, `findutils 4.10.0`, `tar 1.35`, `gzip 1.13`, `xz 5.6.2`, `bzip2 1.0.8`, `diffutils 3.10`, `patch 2.7.6`, `make 4.4.1`, `which 2.21`
- `git 2.47.1` (`glibc` & `musl`)
- `CPython 3.12.7` (`glibc`)
- `weblinux-init` PID 1 (`glibc` & `musl`)

## Blocked (`BLOCKED`)
- `apk-tools 2.14.6`: missing `openssl/crypto.h` + guest TLS networking.
- `apt / dpkg`: C++ `libapt-pkg`, `gnutls`, `xxhash`, `zstd`, guest networking.
- `pacman 7.0.0`: Meson build system absent on Fedora-45 host + `libarchive`, `gpgme`, `curl`, OpenSSL.
- `dnf / rpm`: `libdnf`, `libsolv`, `librpm`, `sqlite`, `curl`, OpenSSL.
- `zypper / rpm`: `libzypp`, Boost, `libsolv`, `librpm`, `curl`, OpenSSL.
- `systemd`: requires cgroups v2, udev, D-Bus.
