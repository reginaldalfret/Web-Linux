# Phase 34.1 — Source Recovery Report (`W34-001`..`W34-005`)

## Summary
- **Resolution:** Recovered all official brintOS repositories on public GitLab (`https://gitlab.com/brintos`) after discovering `brintos.io` is a client-rendered SPA and GitHub mirrors (`github.com/brintos/*`) do not exist.
- **Recovered Repositories & Verified SHAs (`git ls-remote`):**
  - `brintos/linux-in-the-browser`: `https://gitlab.com/brintos/linux-in-the-browser.git` (`c27232b1a20b571f71b7b94dd9caa29d05ee342e`)
  - `brintos/toolchain/brintium`: `https://gitlab.com/brintos/toolchain/brintium.git` (`c6b209781949207341c443e2810f571304ef728a`)
  - `brintos/toolchain/hwjs-cc`: `https://gitlab.com/brintos/toolchain/hwjs-cc.git` (`21f0d4cae65641b0b8ac1af85f9112a4a2c01e3e`)
  - `brintos/toolchain/llvm-project`: `https://gitlab.com/brintos/toolchain/llvm-project.git` (`76768a57d11619b4e145cdc8d879e9253327826d`, base `60513b8d6ebacde46e8fbe4faf1319ac87e990e3`)
  - `brintos/packages/modified/linux`: `https://gitlab.com/brintos/packages/modified/linux.git` (`a6a5c6a404d3c491c32f17ff6e30dfa38a036846`)
  - `brintos/toolchain/musl`: `https://gitlab.com/brintos/toolchain/musl.git` (`b680d89082c260fd32a9ca8d3fea881da0262e44`)
  - `brintos/packages/unmodified/busybox`: `https://gitlab.com/brintos/packages/unmodified/busybox.git` (`be7d1b7b1701d225379bc1665487ed0871b592a5` pinned submodule)
  - `brintos/hardwarejs`: `https://gitlab.com/brintos/hardwarejs.git` (`712bccafc9662ad058495900946b495c5b24dc84`)
- **Manifest Updated:** [toolchain-manifest.json](file:///E:/Web-Linux/weblinux-local/tools/wasm-linux-toolchain/toolchain-manifest.json) (`schemaVersion: 2`, `upstreamBlocked: false`).
