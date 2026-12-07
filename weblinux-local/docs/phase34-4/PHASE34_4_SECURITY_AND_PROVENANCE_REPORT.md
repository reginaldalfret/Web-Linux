# Phase 34.4 Security & Provenance Report

- Guest networking remains disabled by default (`withheld: [{ kind: "net", cause: "unavailable" }]`).
- All sources fetched from official upstream GNU, Python.org, Kernel.org (Git), zlib, xz, bzip2, and Alpine tarballs.
- Large rootfs blobs remain staged outside Git in `D:\weblinux-disks\wasm32-distros\`.
