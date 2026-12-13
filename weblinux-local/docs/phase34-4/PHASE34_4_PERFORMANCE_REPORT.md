# Phase 34.4 Performance Report

- **Edge 5-trial `debian-wasm32` Stop/Start reboot times**: `[2556, 2966, 2904, 2151, 2583]` ms (median **2583 ms**, mean **2632 ms**).
- **Cold 6-distro mean `shell-ready`**: **4082 ms** (Edge), **3427 ms** (Chrome), even with expanded 74.73 MiB `glibc` rootfs bundles containing CPython 3.12.7 + Git 2.47.1.
