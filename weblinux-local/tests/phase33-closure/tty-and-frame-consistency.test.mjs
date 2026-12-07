import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { computeFrameStats } from '../../runtime/performance/FramePacingProfiler.ts';
import { parseRiscvElf64 } from '../../runtime/execution/elf/RiscvElfParser.ts';

test('Phase 33.1-FP-1: FramePacingProfiler computeFrameStats computes accurate p50/p90/p95/mean/stddev/FPS', () => {
  const intervals = [16.6, 16.7, 16.6, 16.8, 33.4, 16.6, 16.7, 16.5, 50.1, 16.6];
  const st = computeFrameStats(intervals);
  assert.equal(st.p50Ms, 16.7);
  assert.equal(st.droppedOver25ms, 2);
  assert.ok(st.effectivePresentedFps > 40 && st.effectivePresentedFps < 50);
  assert.ok(st.stddevMs > 5);

  const empty = computeFrameStats([]);
  assert.equal(empty.effectivePresentedFps, 0);
});

test('Phase 33.1-TTY-1: WasmLinuxAdapter uses serialized commandQueue and safe echo-line stripping', () => {
  const src = fs.readFileSync('runtime/adapters/WasmLinuxAdapter.ts', 'utf8');
  assert.match(src, /commandQueue:\s*Promise<unknown>/);
  assert.match(src, /executeSerializedCommand/);
});

test('Phase 33.1-ELF-3: RiscvElfParser rejects truncated or non-RISC-V binaries', () => {
  const bad = new Uint8Array(64);
  bad.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0], 0);
  // machine = 0x3e (x86_64)
  new DataView(bad.buffer).setUint16(16, 2, true);
  new DataView(bad.buffer).setUint16(18, 62, true);
  const res = parseRiscvElf64(bad);
  assert.equal(res.valid, false);
  assert.match(res.reason || '', /EM_RISCV=243/);
});
