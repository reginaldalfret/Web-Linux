# Executable & Shared Library Cache Report

`SharedArtifactCache.makeLibcBinaryKey()` keys executables/libraries by `(binaryName, sha256, libc, abiVersion)`, preventing cross-libc (`glibc` vs `musl`) collisions.
