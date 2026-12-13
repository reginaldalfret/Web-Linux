# Phase 34.5 Architecture

Coordinates L0 Browser HTTP/SW & Wasm module reuse, L1 `AdaptiveCacheManager` (weighted LRU, pinning, refcounting, memory-pressure bypass), L2 `OpfsArtifactCache` (SHA-256 content-addressed `weblinux-cache/` with atomic `.tmp` staging), and L3 `SharedArtifactCache` + `AdaptivePrefetchEngine`.
