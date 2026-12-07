#!/usr/bin/env node
/**
 * Phase 33.1 — Fair ELF AOT vs Preparation Benchmark (5+ Trials + Warmup)
 * Measures ELF inspection, translation, Wasm compilation, instantiation, cold execution,
 * warm execution, and amortized repeated execution cost on the static ELF64 checksum binary.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ElfAotPipeline } from '../../runtime/execution/elf/ElfAotPipeline.ts';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';
import { buildRiscvElf64 } from './elf-aot-integration.test.mjs';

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
  const outPath = 'D:\\weblinux-disks\\phase33-closure\\elf-aot-benchmark.json';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // 1024-byte rodata checksum static RISC-V ELF64
  const rodata = new Uint8Array(1024);
  for (let i = 0; i < rodata.length; i++) rodata[i] = (i * 17 + 3) & 0xff;
  const prog = [
    ((1 << 12) | (8 << 7) | 0x37) >>> 0, // lui x8, 1 (4096)
    encI(0, 0, 0, 5),                    // acc = 0
    encI(0, 0, 0, 6),                    // i = 0
    encI(1024, 0, 0, 7),                 // n = 1024
    encI(31, 0, 0, 12),                  // prime = 31
    encR(0x00, 6, 8, 0, 9),              // ptr = x8 + i
    encI(0, 9, 4, 13, 0x03),             // lbu x13, 0(x9)
    encR(0x01, 12, 5, 0, 5),             // mul
    encR(0x00, 13, 5, 0, 5),             // add
    encI(1, 6, 0, 6),                    // i++
    encB(-20, 7, 6, 4),                  // blt i, n
    encR(0x00, 5, 10, 4, 10),            // a0 = a0 ^ acc
    0x00000067,                          // exit
  ];
  const elfBytes = buildRiscvElf64(prog, rodata);

  const router = new ExecutionRouter();
  const pipeline = new ElfAotPipeline();

  const tPrep0 = performance.now();
  const prep = await pipeline.prepareElf('bench-elf-1k', elfBytes, router);
  const totalPrepMs = Number((performance.now() - tPrep0).toFixed(4));

  const coldExec = await pipeline.executePreparedElf('bench-elf-1k', elfBytes, router, 99n, 0n);

  const warmSamples = [];
  for (let i = 0; i < 10; i++) {
    const r = await pipeline.executePreparedElf('bench-elf-1k', elfBytes, router, 99n, 0n);
    warmSamples.push(r.execMs);
  }

  const report = {
    timestamp: new Date().toISOString(),
    elfBytes: elfBytes.byteLength,
    elfSha256: prep.elfSha256,
    wasmBytes: prep.wasmBytes?.byteLength,
    wasmSha256: prep.wasmSha256,
    translatorVersion: prep.translatorVersion,
    preparation: {
      totalPrepMs,
      translateMs: prep.translateMs,
      compileMs: prep.compileMs,
    },
    coldExecMs: coldExec.execMs,
    prepPlusColdMs: Number((totalPrepMs + (coldExec.execMs || 0)).toFixed(4)),
    warmExecStatsMs: calcStats(warmSamples),
    amortized10RunsMs: Number(((totalPrepMs + warmSamples.reduce((a, b) => a + b, 0)) / 10).toFixed(4)),
    returnValue: String(coldExec.returnValue),
  };

  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
