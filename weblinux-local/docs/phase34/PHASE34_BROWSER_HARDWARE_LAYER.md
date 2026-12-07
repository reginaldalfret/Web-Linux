# Phase 34 — Browser Hardware Layer Report

**Directory:** [`runtime/wasmLinux/`](../../runtime/wasmLinux/)
- [`WasmLinuxMachine.ts`](../../runtime/wasmLinux/WasmLinuxMachine.ts): Experimental `wasm-native` runtime coordinator.
- [`WasmKernelLoader.ts`](../../runtime/wasmLinux/WasmKernelLoader.ts): Kernel verification & compilation.
- [`WasmMemoryManager.ts`](../../runtime/wasmLinux/WasmMemoryManager.ts), [`WasmCpuScheduler.ts`](../../runtime/wasmLinux/WasmCpuScheduler.ts), [`WasmProcessRuntime.ts`](../../runtime/wasmLinux/WasmProcessRuntime.ts), [`WasmSyscallBridge.ts`](../../runtime/wasmLinux/WasmSyscallBridge.ts).
- [`WasmDevices.ts`](../../runtime/wasmLinux/WasmDevices.ts): `WasmConsoleDevice`, `WasmBlockDevice`, `WasmNetworkDevice`, `WasmTimerDevice`, `WasmEntropyDevice`, `WasmAudioDevice`, `WasmGraphicsDevice`.
