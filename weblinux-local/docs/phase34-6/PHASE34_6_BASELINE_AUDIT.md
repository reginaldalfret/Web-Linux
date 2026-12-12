# Phase 34.6 Baseline & Dependency Audit

**Branch**: \`phase-34.6-distribution-ecosystem-completion\` (branched from \`345de72\`, \`phase-34.5-adaptive-cache-engine\`)  
**Date**: 2026-12-12

## 1. Verified Baseline State
- **Kernel**: \`vmlinux.wasm\` (45,811,002 B, SHA-256 \`3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540\`, Linux 6.12.0 \`wasm32-hwjs-linux-6.12\`).
- **Adaptive Cache Engine (Phase 34.5)**: \`AdaptiveCacheManager.ts\`, \`OpfsArtifactCache.ts\`, \`SharedArtifactCache.ts\`, \`AdaptivePrefetchEngine.ts\` integrated in \`WasmKernelLoader.ts\`, \`Wasm32ConsoleView.tsx\`, and \`sw.js\`. 61/61 tests passing.
- **Userspace (Phase 34.4)**:
  - \`glibc 2.43\` (Debian, Ubuntu, Arch, Fedora, openSUSE): GNU Bash 5.2, Coreutils 9.5, grep, sed, gawk, findutils, tar, gzip, xz, bzip2, diffutils, patch, make, which, Git 2.47.1, CPython 3.12.7, \`weblinux-init\`.
  - \`musl 1.2.5\` (Alpine): All standalone GNU/compression utilities, Git 2.47.1, \`weblinux-init\`; \`musl/python-3.12.7\` had 66 \`Modules/*.o\` compiled and awaited final \`HwjsCoroutinize\` link.
- **Toolchain C++ Check**: \`brintium\` provides \`brintc++\` driver, but \`brintium/sysroot/\` ships no \`libstdc++\` or \`libc++\` wasm32 target libraries (only LLVM test fixtures). C-based package managers (\`apk-tools\`, \`dpkg\`, \`rpm\`) and C dependencies (\`OpenSSL\`, \`zstd\`, \`xz/liblzma\`, \`bzip2/libbz2\`, \`sqlite3\`, \`popt\`, \`libarchive\`) can be cross-compiled directly once staged; C++ package managers (\`apt/libapt-pkg\`, \`libdnf\`, \`libzypp/Boost\`) and Meson-only \`pacman-7.0.0\` face concrete toolchain/dependency gaps documented per workstream.
