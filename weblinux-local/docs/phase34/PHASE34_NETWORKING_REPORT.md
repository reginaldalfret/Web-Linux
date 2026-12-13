# Phase 34 — Networking Report

- `WasmNetworkDevice` ([`runtime/wasmLinux/WasmDevices.ts`](../../runtime/wasmLinux/WasmDevices.ts)) reuses [`validateRelayConfig`](../../runtime/network/relayConfig.ts) directly:
  - Guest networking is **disabled by default** (`isEnabled() === false`).
  - Insecure remote `ws://` relays and implicit localhost fallbacks are rejected (`Phase 34.5`).
  - Only explicit `wss://` (or opt-in loopback) relay configurations are permitted.
