#!/usr/bin/env node
/**
 * Phase 34 — Wasm-Native Subsystem & Kernel Compilation Benchmark (5+ Trials + Warmup)
 */

import fs from 'node:fs';
import path from 'node:path';
import { WasmLinuxMachine } from '../../runtime/wasmLinux/WasmLinuxMachine.ts';
import { PROT_READ, PROT_WRITE } from '../../runtime/wasmLinux/WasmMemoryManager.ts';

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

async function main() {
  const outPath = 'D:\\weblinux-disks\\phase34-wasm-native-linux\\wasm-performance-benchmark.json';
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const machine = new WasmLinuxMachine(4);
  const kernelBytes = fs.readFileSync('apps/web/public/runtime/vmlinux-wasm64_nommu.wasm');

  // 1. Kernel Wasm compilation (1 warmup + 5 measured trials)
  await machine.verifyKernel(kernelBytes, { abiVersion: 'wasm64_nommu-7.0', requiredExports: ['start_kernel'] });
  const kernelCompileSamples = [];
  for (let i = 0; i < 5; i++) {
    const res = await machine.verifyKernel(kernelBytes, { abiVersion: 'wasm64_nommu-7.0', requiredExports: ['start_kernel'] });
    kernelCompileSamples.push(res.compileMs);
  }

  // 2. MMU fork COW + mmap + mprotect (warmup + 10 trials)
  const init = machine.processRuntime.createInitProcess();
  const pSpace = machine.memoryManager.getAddressSpace(init.pid);
  const addr = pSpace.mmap(0, 16384, PROT_READ | PROT_WRITE);
  pSpace.writeBytes(addr, new Uint8Array(1024).fill(7));

  const forkCowSamples = [];
  for (let i = 0; i < 10; i++) {
    const t0 = performance.now();
    const { childPid } = machine.processRuntime.fork(init.pid);
    const cSpace = machine.memoryManager.getAddressSpace(childPid);
    cSpace.writeBytes(addr, new Uint8Array([9]));
    machine.processRuntime.exit(childPid, 0);
    machine.processRuntime.waitpid(init.pid, childPid);
    forkCowSamples.push(performance.now() - t0);
  }

  // 3. Syscall bridge dispatch (10,000 getpid calls across 5 trials)
  const syscallSamples = [];
  for (let t = 0; t < 5; t++) {
    const t0 = performance.now();
    for (let i = 0; i < 10000; i++) {
      machine.syscallBridge.dispatch(init.pid, 172);
    }
    syscallSamples.push(performance.now() - t0);
  }

  const report = {
    timestamp: new Date().toISOString(),
    kernelSizeBytes: kernelBytes.byteLength,
    kernelCompileMs: calcStats(kernelCompileSamples),
    mmuForkCowWriteReapMs: calcStats(forkCowSamples),
    syscall10kGetpidMs: calcStats(syscallSamples),
  };

  fs.writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
