# WebAssembly Compilation Cache Report

`WasmKernelLoader.ts` caches verified `WebAssembly.Module` objects keyed by `(sha256, abiVersion)`. Verified `first.module === second.module` with `compileMs === 0` on repeat load, eliminating redundant 45.8 MB `validate()` + `SHA-256` + `compile()` work.
