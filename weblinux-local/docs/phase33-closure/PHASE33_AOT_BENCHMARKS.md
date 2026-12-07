# Phase 33.1 — ELF AOT Benchmarks

**Script:** [`tests/phase33-closure/elf-aot-benchmark.mjs`](../../tests/phase33-closure/elf-aot-benchmark.mjs)  
**Workload:** `1,488`-byte static RISC-V ELF64 (`1,024`-byte `.rodata` polynomial checksum) | **Trials:** `10`  
**Raw Data:** `D:\weblinux-disks\phase33-closure\elf-aot-benchmark.json`

| Metric | Measured Value |
|---|---|
| `elfSha256` | `9a23b70ce1148d93fe7de673f47ad1151a12855e4effb83d76247d2ca23d212e` |
| `wasmSha256` (`676` bytes) | `10e377b9eddb0edfdbc3650ed36c51b526c2b1883d540053f6d95eb803ac73e7` |
| Total Preparation (`totalPrepMs`) | `63.6055 ms` (`translate: 2.367 ms`, `compile: 1.621 ms`) |
| Cold Execution (`coldExecMs`) | `0.1634 ms` (`prepPlusColdMs: 63.7689 ms`) |
| Warm Execution (`p50` / `mean` / `stddev`) | **`0.0122 ms`** / `0.0180 ms` / `0.0129 ms` (`min: 0.0092 ms`, `p95: 0.0462 ms`) |
| Amortized 10-Run Total | `6.3786 ms / run` |
