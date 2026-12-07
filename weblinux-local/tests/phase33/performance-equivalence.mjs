#!/usr/bin/env node
/**
 * Phase 33 — Equivalent Performance Comparison Benchmark
 * Separates compilation/translation cost from warm repeated execution across identical
 * 10,000-iteration integer sum and memory-checksum workloads:
 *   - Variant A: Direct-Wasm (WASI Preview 1)
 *   - Variant B: AOT-Wasm (RV64I + M translated via translateRv64ToWasm)
 *   - Variant C: Quick Workspace (end-to-end SHA-256 + Router + Direct-Wasm)
 */

import fs from 'node:fs';
import path from 'node:path';
import { DirectWasmExecutor } from '../../runtime/execution/DirectWasmExecutor.ts';
import { translateRv64ToWasm } from '../../runtime/execution/aot/RiscvAotTranslator.ts';
import { QuickWorkspace } from '../../runtime/execution/QuickWorkspace.ts';
import { buildWasiSumModule, createDirectWasmToolEntry } from '../../runtime/execution/DirectWasmTools.ts';

function calcStats(values) {
  const nums = [...values].sort((a, b) => a - b);
  const pct = (p) => nums[Math.min(nums.length - 1, Math.floor(nums.length * p))];
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
  return {
    n: nums.length,
    min: Number(nums[0].toFixed(4)),
    p50: Number(pct(0.5).toFixed(4)),
    p90: Number(pct(0.9).toFixed(4)),
    p95: Number(pct(0.95).toFixed(4)),
    max: Number(nums[nums.length - 1].toFixed(4)),
    mean: Number(mean.toFixed(4)),
    stddev: Number(Math.sqrt(variance).toFixed(4)),
  };
}

const encR = (f7, rs2, rs1, f3, rd, op = 0x33) => ((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encI = (imm, rs1, f3, rd, op = 0x13) => (((imm & 0xfff) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encB = (imm, rs2, rs1, f3, op = 0x63) => ((((imm >>> 12) & 1) << 31) | (((imm >>> 5) & 0x3f) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (((imm >>> 1) & 0xf) << 8) | (((imm >>> 11) & 1) << 7) | op) >>> 0;

async function main() {
  const outPath = 'D:\\weblinux-disks\\phase33-compatibility-stabilization\\performance-equivalence.json';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // Equivalent 10,000-iteration sum(0..9999) in both Direct-Wasm and RV64I AOT
  const wasiSumBytes = buildWasiSumModule(10000);
  const directExec = new DirectWasmExecutor();
  const coldDirect = await directExec.execute(wasiSumBytes, {}, 'sum-10k');
  const directWarm = [];
  for (let i = 0; i < 10; i++) {
    const r = await directExec.execute(wasiSumBytes, {}, 'sum-10k');
    directWarm.push(r.instantiateMs + r.execMs);
  }

  // RV64I equivalent: a0 = sum, t0 (x5) = 0, t1 (x6) = 10000 (via LUI/ADDI: a1 passes limit=10000)
  const rvSumProg = new Uint32Array([
    encI(0, 0, 0, 5),              // addi x5, x0, 0
    encR(0x00, 5, 10, 0, 10),      // add  x10, x10, x5
    encI(1, 5, 0, 5),              // addi x5, x5, 1
    encB(-8, 11, 5, 4),            // blt  x5, x11 (10000), -8
    0x00008067,                    // ret
  ]);
  const aotRes = translateRv64ToWasm(rvSumProg);
  const tComp0 = performance.now();
  const aotMod = await WebAssembly.compile(aotRes.wasmBytes);
  const aotCompileMs = Number((performance.now() - tComp0).toFixed(4));
  const tInst0 = performance.now();
  const aotInst = await WebAssembly.instantiate(aotMod);
  const aotInstMs = Number((performance.now() - tInst0).toFixed(4));

  // Warmup AOT
  aotInst.exports.run(0n, 10000n, 4096);
  const aotWarm = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const sum = aotInst.exports.run(0n, 10000n, 4096);
    aotWarm.push(performance.now() - t0);
    if (sum !== 49995000n) throw new Error(`Unexpected AOT sum: ${sum}`);
  }

  // Quick Workspace end-to-end
  const qw = new QuickWorkspace();
  const tool = await createDirectWasmToolEntry('sum-10k', wasiSumBytes);
  qw.registerTool(tool.manifest, tool.bytes);
  await qw.runTool('sum-10k'); // warmup
  const qwWarm = [];
  for (let i = 0; i < 10; i++) {
    const r = await qw.runTool('sum-10k');
    qwWarm.push(r.timeToInteractiveMs);
  }

  const report = {
    timestamp: new Date().toISOString(),
    workload: 'sum(0..9999) == 49,995,000',
    trials: 10,
    directWasm: {
      coldCompileMs: coldDirect.compileMs,
      coldTotalMs: Number((coldDirect.compileMs + coldDirect.instantiateMs + coldDirect.execMs).toFixed(4)),
      warmStatsMs: calcStats(directWarm),
    },
    aotRv64I: {
      translateMs: aotRes.translateMs,
      compileMs: aotCompileMs,
      instantiateMs: aotInstMs,
      prepPlusFirstExecMs: Number((aotRes.translateMs + aotCompileMs + aotInstMs + aotWarm[0]).toFixed(4)),
      warmExecStatsMs: calcStats(aotWarm),
    },
    quickWorkspace: {
      warmTtiStatsMs: calcStats(qwWarm),
    },
  };

  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
