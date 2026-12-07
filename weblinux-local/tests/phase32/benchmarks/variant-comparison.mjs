#!/usr/bin/env node
/**
 * Phase 32 — Multi-Variant Execution Comparison Benchmark
 * Compares Variant C (AOT-translated RV subset -> Wasm), Variant D (Direct-Wasm WASI),
 * Variant E (Quick Workspace TTI), and JS RV reference across 5 measured trials + warmup.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DirectWasmExecutor } from '../../../runtime/execution/DirectWasmExecutor.ts';
import { AotModuleRegistry } from '../../../runtime/execution/AotModuleRegistry.ts';
import { QuickWorkspace } from '../../../runtime/execution/QuickWorkspace.ts';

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

function lebU(n) {
  const out = [];
  let v = n >>> 0;
  do { let b = v & 0x7f; v >>>= 7; if (v) b |= 0x80; out.push(b); } while (v);
  return out;
}
function wasmSec(id, payload) {
  return [id, ...lebU(payload.length), ...payload];
}
function wasmStr(s) {
  const b = [...Buffer.from(s)];
  return [...lebU(b.length), ...b];
}

// Direct-Wasm module that loops 3000 times summing 0..2999 (matching guest intLoop workload) and exits 0
function buildDirectWasmLoopModule() {
  const typeSec = wasmSec(1, [
    0x02,
    0x60, 0x01, 0x7f, 0x00,
    0x60, 0x00, 0x00,
  ]);
  const importSec = wasmSec(2, [
    0x01,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('proc_exit'), 0x00, 0x00,
  ]);
  const funcSec = wasmSec(3, [0x01, 0x01]);
  const memSec = wasmSec(5, [0x01, 0x00, 0x01]);
  const exportSec = wasmSec(7, [
    0x02,
    ...wasmStr('memory'), 0x02, 0x00,
    ...wasmStr('_start'), 0x00, 0x01,
  ]);
  // locals: 0=i (i32), 1=s (i32)
  // loop: s += i; i += 1; br_if 0 (i < 3000); call proc_exit(0)
  const body = [
    0x01, 0x02, 0x7f, // 2 i32 locals
    0x03, 0x40,       // loop void
      0x20, 0x01, 0x20, 0x00, 0x6a, 0x21, 0x01, // s = s + i
      0x20, 0x00, 0x41, 0x01, 0x6a, 0x22, 0x00, // i = i + 1 (tee)
      0x41, ...lebU(3000), 0x48,                // i < 3000 (i32.lt_s)
      0x0d, 0x00,                               // br_if 0
    0x0b,             // end loop
    0x41, 0x00, 0x10, 0x00,                     // proc_exit(0)
    0x0b,             // end func
  ];
  const codeSec = wasmSec(10, [0x01, ...lebU(body.length), ...body]);
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSec, ...importSec, ...funcSec, ...memSec, ...exportSec, ...codeSec]);
}

const encI = (imm, rs1, f3, rd, op = 0x13) => (((imm & 0xfff) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encR = (f7, rs2, rs1, f3, rd, op = 0x33) => ((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;

async function main() {
  const outPath = 'D:\\weblinux-disks\\phase32-native-execution\\variant-comparison.json';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const directExec = new DirectWasmExecutor();
  const loopWasm = buildDirectWasmLoopModule();
  const loopSha = crypto.createHash('sha256').update(loopWasm).digest('hex');

  // Warmup Direct-Wasm
  await directExec.execute(loopWasm, {}, loopSha);
  const directWarmSamples = [];
  for (let i = 0; i < 5; i++) {
    const t0 = performance.now();
    await directExec.execute(loopWasm, {}, loopSha);
    directWarmSamples.push(performance.now() - t0);
  }

  // Quick Workspace TTI (5 trials)
  const qw = new QuickWorkspace();
  qw.registerTool({
    schemaVersion: 1,
    appId: 'direct-loop-3000',
    binaryFormat: 'wasm-wasi',
    isa: 'wasm32',
    abi: 'wasi-preview1',
    sha256: loopSha,
    preferredTarget: 'direct-wasm',
    fallbackTarget: 'riscv-jit',
  }, loopWasm);
  await qw.runTool('direct-loop-3000');
  const quickWsSamples = [];
  for (let i = 0; i < 5; i++) {
    const r = await qw.runTool('direct-loop-3000');
    quickWsSamples.push(r.timeToInteractiveMs);
  }

  // Variant C: AOT-translated RV64I arithmetic block
  const prog = new Uint32Array([
    encI(7, 10, 0, 10),
    encR(0x00, 11, 10, 0, 10),
    encI(2, 10, 1, 10),
    encR(0x20, 11, 10, 0, 10),
    encR(0x00, 11, 10, 4, 10),
    0x00008067,
  ]);
  const aot = AotModuleRegistry.translateRiscvSubsetToWasm(prog);
  const aotMod = await WebAssembly.compile(aot.wasmBytes);
  const aotInst = await WebAssembly.instantiate(aotMod);
  // Warmup
  for (let k = 0; k < 1000; k++) aotInst.exports.run(k, 3);
  const aotSamples = [];
  for (let t = 0; t < 5; t++) {
    const t0 = performance.now();
    let acc = 0;
    for (let k = 0; k < 3000; k++) acc ^= aotInst.exports.run(k, 3);
    if (acc === 0xdeadbeef) console.log(acc);
    aotSamples.push(performance.now() - t0);
  }

  const out = {
    timestamp: new Date().toISOString(),
    variants: {
      directWasmLoop3000Ms: { samples: directWarmSamples, stats: calcStats(directWarmSamples) },
      quickWorkspaceLoop3000Ms: { samples: quickWsSamples, stats: calcStats(quickWsSamples) },
      aotRvBlock3000CallsMs: { translateMs: aot.translateMs, wasmBytes: aot.wasmBytes.length, samples: aotSamples, stats: calcStats(aotSamples) },
    },
  };
  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
