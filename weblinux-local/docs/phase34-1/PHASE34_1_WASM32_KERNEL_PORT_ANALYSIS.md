# Phase 34.1 — `arch/wasm32` Kernel Port Analysis

- **Kernel Source:** `brintos/packages/modified/linux` (`a6a5c6a404d3c491c32f17ff6e30dfa38a036846`, Linux 6.12 LTS `wasm32` branch).
- **Single-Memory Model:** `vmlinux.wasm` imports a single shared memory (`env.kernel_memory`) and uses host-serviced leaf uaccess (`linux.raw_copy_from_user`, `linux.remote_user_copy`) rather than multi-memory, enabling WebKit/Safari compatibility alongside Chromium/Edge/Firefox.
- **Coroutinization & psABI Runtime:** Kernel link runs `HwjsCoroutinize.so` (19,894 coroutinized functions out of 72,599), `uaccess-leaf-witness` (`OK`), `wasm-leb-width` (`0` padded), and embeds `hwjs.rt.so` (49,204 bytes), `hwjs.rt4.so` (49,558 bytes), and `hwjs.rt.provenance` (211 bytes) custom sections.
