import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WasmLinuxMachine } from '../../runtime/wasmLinux/WasmLinuxMachine.ts';

const ARTIFACT_DIR = 'D:/weblinux-disks/phase34-1-artifacts';
const VMLINUX_PATH = path.join(ARTIFACT_DIR, 'vmlinux.wasm');
const BUSYBOX_PATH = path.join(ARTIFACT_DIR, 'busybox.wasm');

test('Phase 34.1 Wasm32 Kernel & BusyBox Validation: verifies arch/wasm32 Linux 6.12 & BusyBox when staged', async (t) => {
  if (!fs.existsSync(VMLINUX_PATH) || !fs.existsSync(BUSYBOX_PATH)) {
    t.skip(`External Phase 34.1 artifacts not staged at ${ARTIFACT_DIR}`);
    return;
  }

  const machine = new WasmLinuxMachine();
  const preflight = machine.preflight();
  assert.equal(preflight.ok, true);

  const kernelBytes = fs.readFileSync(VMLINUX_PATH);
  const loaded = await machine.verifyKernel(kernelBytes, {
    abiVersion: 'wasm32-hwjs-linux-6.12',
    expectedSha256: '3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540',
    requiredExports: ['__wasm_call_ctors', 'wasm_start_kernel', 'wasm_syscall', 'hwjs_done'],
  });
  assert.equal(loaded.sizeBytes, 45811002);
  assert.equal(loaded.imports.length, 14);
  assert.equal(loaded.exports.length, 160);
  assert.ok(loaded.imports.some((i) => i.module === 'env' && i.name === 'kernel_memory' && i.kind === 'memory'));
  assert.ok(loaded.imports.some((i) => i.module === 'hwjs_suspend' && i.name === 'park'));

  const bbBytes = fs.readFileSync(BUSYBOX_PATH);
  assert.equal(WebAssembly.validate(bbBytes), true);
  const bbMod = await WebAssembly.compile(bbBytes);
  const bbImps = WebAssembly.Module.imports(bbMod);
  const bbExps = WebAssembly.Module.exports(bbMod);
  assert.equal(bbBytes.byteLength, 3986821);
  assert.ok(bbImps.some((i) => i.module === 'env' && i.name === 'user_memory' && i.kind === 'memory'));
  assert.ok(bbImps.some((i) => i.module === 'linux' && i.name === 'syscall'));
  assert.ok(bbImps.some((i) => i.module === 'hwjs_suspend' && i.name === 'park'));
  assert.ok(bbExps.some((e) => e.name === '_start'));
});
