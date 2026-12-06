# Phase 32 — Test Results

## 1. Unit, Differential, & Integration Tests (`node --test`)

**Result:** `37/37` passed (`0` failed, `0` skipped) in `756.87 ms`:
- `tests/phase32/phase32-execution.test.mjs` (`5/5` passed):
  - `Phase 32.1`: `DirectWasmExecutor` WASI execution + disallowed host import rejection.
  - `Phase 32.2`: `AotModuleRegistry` RV-to-Wasm differential equivalence across 5 vectors + `ECALL` (`0x73`) rejection.
  - `Phase 32.3`: `ExecutionRouter` routing (`direct-wasm`, `riscv-jit` forced for `riscv64-elf`, SHA-256 tamper rejection).
  - `Phase 32.4`: `QuickWorkspace` tool execution (`< 100 ms`).
  - `Phase 32.5`: `linux.js`/`linux-worker.js` `jit_module_push` + `dl_load_push`, `16 MiB` GC-nudge cap, `jitcache.js` `Uint32Array` diffing, and `ExecutionProfiler`.
- `tests/phase31/pwa-unit.test.mjs` (`4/4` passed)
- `tests/phase30/*.test.mjs` (`20/20` passed: capabilities, JIT cache, relay security, OPFS durability)
- `tests/runtime-foundations/*.test.js` (`19` sub-assertions across 3 test suites passed)
- `tests/boot-preflight.test.js`, `tests/cryptographic-integrity.test.js`, `tests/manifest-validation.test.js` (`3/3` passed)

## 2. TypeScript & Production Build

- `npx tsc --noEmit`: **PASS (`0` errors)**
- `npm run build` (`tsc && vite build`): **PASS (`3.37 s`)**
- `node --check` on `linux.js`, `linux-worker.js`, `jitcache.js`: **PASS**

## 3. Live 6-Distro Qualification (`phase30-benchmark.js`)

- `5/6` passed (`debian-firefox`, `ubuntu-kde-epiphany`, `arch-kde`, `fedora-kde`, `alpine-kde`).
- `1/6` (`opensuse-tumbleweed-kde`) reached `waylandActive=true, rvActive=true, frames=8090, rendered=true` at `180 s`, then timed out before `panelReady`/`guestReady`.
