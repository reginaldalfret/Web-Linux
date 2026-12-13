# Guest Runtime and Persistence Report

Source: `docs/phase34-8-1/results/six-distros-and-perf.json`.

- **Within-Session Guest Filesystem:** Creating, appending, syncing, reading, and deleting `/home/weblinux/p3481_persist.txt` works cleanly inside the guest Linux 6.12 `wasm32` VFS.
- **Cross-Reload Guest Rootfs Persistence (`persistedAcrossReload: false`):** Hard browser reload (`page.reload()`) re-instantiates the `wasm32` guest from the immutable `rootfs.json` + `blob` image into memory, so files written to `/home/weblinux` did not persist across reload in Edge or Chrome.
- **OPFS Artifact & Storage Layer:** `OpfsArtifactCache` and `OpfsManager` persist cached runtime/distro artifacts in browser OPFS across reloads (verified in `tests/phase34-5/adaptive-cache.test.mjs`). Full writable guest `/` overlay persistence across hard reloads remains an explicit future enhancement rather than an assumed guarantee.
