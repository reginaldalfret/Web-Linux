# OPFS Persistent Cache Report

`OpfsArtifactCache.ts` stores content-addressed objects under `weblinux-cache/objects/sha256/<prefix>/<hash>` using `.tmp` staging, `recoverIncompleteWrites()`, and SHA-256 verification on read. Completely isolated from `weblinux-wasm32-fs-*` guest storage.
