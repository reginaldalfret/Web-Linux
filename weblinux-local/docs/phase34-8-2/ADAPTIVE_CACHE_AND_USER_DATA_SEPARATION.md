# Adaptive Cache and User Data Separation

- **Disposable Cache Namespace:** `AdaptiveCacheManager` / `OpfsArtifactCache` stores cached kernels, compiled Wasm metadata, and shared artifacts under `weblinux-cache-v1/`.
- **Persistent Guest Namespace:** `guest-storage-worker.js` stores user files and guest filesystem metadata under `weblinux/guest-storage/distributions/<distroId>/`.
- **Verified Separation:** In `qualify_p3482_persistence.mjs`, `root.removeEntry('weblinux-cache-v1', { recursive: true })` was executed before full browser restart, and `DEBIAN_DATA_001` survived intact in both Edge and Chrome.
