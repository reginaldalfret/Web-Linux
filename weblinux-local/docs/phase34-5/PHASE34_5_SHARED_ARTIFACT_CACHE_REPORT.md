# Shared Artifact Cache Report

`SharedArtifactCache.ts` deduplicates `vmlinux.wasm` (45,811,002 B) across all 6 distros while enforcing strict `(architecture, abiVersion, libc)` isolation so `glibc` artifacts never satisfy `musl` lookups.
