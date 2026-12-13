# Phase 34.2 — Application Integration Architecture

- **Execution Path:**
  `WebLinux UI (Landing / DistributionSelector)` → `App.tsx (wasm32-linux)` → `Wasm32ConsoleView.tsx` → `WasmLinuxMachine` (`preflight()` + `verifyKernel()`) & `ExecutionRouter` (`wasm32-hwjs`) → `wasm32-host.html` (same-origin COOP/COEP iframe) → `wasm32-provider.js` (OPFS-backed `FsView` + `serveFsViewTunnel`) → `hardware.js` (`HardwareJS`) → `vmlinux.wasm` (Linux 6.12) → `busybox.wasm` (`ash` shell).
- **Formal State Machine (`Wasm32LifecycleState`):**
  `idle` → `preflight` → `loading-artifacts` → `initializing-runtime` → `booting-kernel` → `kernel-running` → `initializing-userspace` → `shell-ready` → `stopping` → `stopped` / `error`.
  Transitions are driven strictly by `WasmBootPreflight`, `WasmKernelLoader`, `hardwarejs` state callbacks (`phase: 'kernel', running: true`), and observed `@hwjs:~#` shell readiness.
