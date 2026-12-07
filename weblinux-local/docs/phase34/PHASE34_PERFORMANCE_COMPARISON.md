# Phase 34 — Performance Comparison

**Benchmark Script:** [`tests/phase34/wasm-performance-benchmark.mjs`](../../tests/phase34/wasm-performance-benchmark.mjs)  
**Raw Data:** `D:\weblinux-disks\phase34-wasm-native-linux\wasm-performance-benchmark.json`

| Subsystem / Metric | Trials | Min | P50 | P95 | Mean | StdDev |
|---|---:|---:|---:|---:|---:|---:|
| **`vmlinux-wasm64_nommu.wasm` (`7.38 MB`) Compile** | `5` | `18.603 ms` | **`19.875 ms`** | `23.706 ms` | `20.512 ms` | `1.754 ms` |
| **Full-MMU `fork()` COW + Write + Exit + `waitpid()`** | `10` | `0.0093 ms` | **`0.0208 ms`** | `0.2911 ms` | `0.0454 ms` | `0.0821 ms` |
| **`WasmSyscallBridge` `10,000` `getpid` Dispatches** | `5` | `0.1190 ms` | **`0.2750 ms`** | `0.7050 ms` | `0.3443 ms` | `0.1956 ms` |

End-to-end Linux 6.12 `arch/wasm32` vs `wasm64_nommu` guest userspace comparisons remain **BLOCKED** until the upstream `arch/wasm32` kernel + `musl` userspace toolchain is available.
