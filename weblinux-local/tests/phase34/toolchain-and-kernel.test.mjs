import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { validateToolchain } from '../../tools/wasm-linux-toolchain/validate-toolchain.mjs';
import { WasmLinuxMachine } from '../../runtime/wasmLinux/WasmLinuxMachine.ts';

test('Phase 34.1: Toolchain validator inspects host tools and verifies vmlinux-wasm64_nommu.wasm', () => {
  const res = validateToolchain();
  assert.equal(res.kernelArtifact.sizeBytes, 7380050);
  assert.equal(res.kernelArtifact.sha256Match, true);
  assert.equal(res.kernelArtifact.wasmValid, true);
  assert.equal(res.kernelArtifact.hasStartKernel, true);
  assert.equal(res.kernelArtifact.hasSyscall0, true);
  assert.equal(res.kernelArtifact.importsCount, 20);
  assert.equal(res.kernelArtifact.exportsCount, 10994);
  assert.equal(res.upstreamBlocked, false); // Phase 34.1: recovered on gitlab.com/brintos
});

test('Phase 34.2: WasmKernelLoader verifies valid kernel artifact and rejects tampered SHA-256', async () => {
  const machine = new WasmLinuxMachine();
  const kernelBytes = fs.readFileSync('apps/web/public/runtime/vmlinux-wasm64_nommu.wasm');
  const loaded = await machine.verifyKernel(kernelBytes, {
    abiVersion: 'wasm64_nommu-7.0',
    expectedSha256: '31287a56f4d80f5767dc2e07abf1986a3722a6fb6f1bef72d714d189a2e65c49',
    requiredExports: ['start_kernel', 'wasm_syscall_0', 'mm_core_init', 'sched_init', 'fork_init'],
  });
  assert.equal(loaded.sizeBytes, 7380050);
  assert.ok(loaded.exports.includes('start_kernel'));

  await assert.rejects(
    () => machine.verifyKernel(kernelBytes, { abiVersion: 'wasm64_nommu-7.0', expectedSha256: '0'.repeat(64), requiredExports: ['start_kernel'] }),
    /SHA-256 mismatch/
  );
});
