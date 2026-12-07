# Dynamic Linking, CPython 3.12.7, Git 2.47.1 & PID 1 Init Report

## Dynamic Linking (`dlopen` / `dlsym` / `dlclose`)
- Built `libweblinux_test.so` via `WASMLD_HWJS=1 WASMLD_HWJS_XMOD_PARTITION_LIBC=... brintld -shared` and `dltest` via `WASMLD_DYNAMIC_MAIN=1`.
- Executed on real Linux 6.12 `vmlinux.wasm`: both `musl 1.2.5` and `glibc 2.43` printed `DLOPEN_OK sum=42` and exited PID 1 with status `0`.

## CPython 3.12.7
- Built `zlib-1.3.2` (`libz.a`) for both `musl` and `glibc`, plus native host `Python 3.12.7` (`--with-build-python`).
- Cross-compiled `glibc` CPython 3.12.7 (39,073,328 B) with `HAVE_CHFLAGS` disabled; staged pure-Python stdlib (`/usr/lib/python3.12`).
- Executed `sys`, `os`, `json`, `hashlib` inside `vmlinux.wasm` (`PY_OK 4999950000 {"v": [3, 12]} 3c0ec3d74967`) and in Edge/Chrome across all 5 `glibc` distributions.

## Git 2.47.1
- Cross-compiled Git 2.47.1 (`NO_CURL=1 NO_EXPAT=1 NO_TCLTK=1 NO_GETTEXT=1 NO_OPENSSL=1`, linked against `libz.a`) for both `glibc` (8,628,044 B) and `musl` (9,009,409 B).
- Verified `git init`, `git add`, `git commit`, and `git --no-pager log --oneline` across all 6 distributions in Edge and Chrome.

## Real C PID 1 Init (`weblinux-init`)
- Compiled minimal C PID 1 init (`weblinux-init`: 11,762 B `glibc`, 8,990 B `musl`) that mounts `/proc`, `/sys`, `/dev`, `/tmp`, `/run`, forwards signals, reaps zombies, and executes `/bin/bash -l`.
- Verified `INIT_OK` + `/proc/version` as PID 1 on `vmlinux.wasm`. Full `systemd` remains `BLOCKED` (requires cgroups v2, udev, D-Bus).

