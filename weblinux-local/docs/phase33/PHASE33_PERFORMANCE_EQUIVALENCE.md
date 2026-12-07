# Phase 33 — Performance Equivalence Report

**Script:** [`tests/phase33/performance-equivalence.mjs`](../../tests/phase33/performance-equivalence.mjs)  
**Workload:** Identical `sum(0..9999) == 49,995,000` (`10` measured trials + warmup)  
**Raw Data:** `D:\weblinux-disks\phase33-compatibility-stabilization\performance-equivalence.json`

| Execution Path | Preparation / Compile Cost | Warm Execution (`p50`) | Warm Mean / StdDev | Notes |
|---|---|---|---|---|
| **Direct-Wasm (`DirectWasmExecutor`)** | `coldCompileMs: 0.2240 ms` (`coldTotal: 0.4390 ms`) | **`0.0310 ms`** | `0.0337` / `0.0119 ms` | WASI Preview 1 (`browser-native-workspace`) |
| **AOT RV64I (`translateRv64ToWasm`)** | `translate: 0.3160 ms`, `compile: 0.1373 ms`, `inst: 0.0279 ms` (`prep+1st: 0.5439 ms`) | **`0.0597 ms`** | `0.0609` / `0.0075 ms` | Verified RV64I `BLT` loop (`49,995,000n` checked) |
| **Quick Workspace (`QuickWorkspace`)** | — | **`0.2250 ms`** | `0.2778` / `0.1179 ms` | Includes SHA-256 + `ExecutionRouter` + WASI |

Compilation/translation is cleanly separated from warm execution, and both Direct-Wasm (`0.031 ms`) and AOT RV64I (`0.060 ms`) execute sub-millisecond once prepared.
