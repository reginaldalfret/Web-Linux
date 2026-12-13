import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';

const SIX_WASM32 = [
  'debian-wasm32',
  'ubuntu-wasm32',
  'arch-wasm32',
  'fedora-wasm32',
  'opensuse-wasm32',
  'alpine-wasm32',
];

const SIX_LEGACY = [
  'debian-firefox',
  'ubuntu-kde-epiphany',
  'arch-kde',
  'opensuse-tumbleweed-kde',
  'fedora-kde',
  'alpine-kde',
];

test('Phase 34.3.1: All six migrated wasm32 distribution manifests exist and route via wasm32-hwjs', async () => {
  const router = new ExecutionRouter();
  for (const id of SIX_WASM32) {
    const p = `apps/web/public/manifests/${id}.json`;
    assert.equal(fs.existsSync(p), true, `Missing manifest ${p}`);
    const m = JSON.parse(fs.readFileSync(p, 'utf8'));
    assert.equal(m.architecture, 'wasm32');
    assert.equal(m.kernelCompatibility, 'linux-6.12.0-wasm32-v0.1-ga6a5c6a404d3');
    assert.equal(m.integrity.kernelSha256, '3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540');

    const decision = await router.route({
      schemaVersion: 1,
      appId: id,
      binaryFormat: 'wasm32-hwjs-linux',
      isa: 'wasm32',
      abi: 'wasm32-hwjs-linux',
      sha256: m.integrity.kernelSha256,
      preferredTarget: 'wasm32-hwjs',
      fallbackTarget: 'wasm32-hwjs',
    });
    assert.equal(decision.selectedTarget, 'wasm32-hwjs');
    assert.equal(decision.fallbackUsed, false);
  }
});

test('Phase 34.3.2: All six staged wasm32 rootfses are BusyBox-free when present', (t) => {
  const base = 'D:/weblinux-disks/wasm32-distros';
  if (!fs.existsSync(base)) {
    t.skip(`External rootfs directory ${base} not staged`);
    return;
  }
  for (const id of SIX_WASM32) {
    const rfPath = path.join(base, id, 'rootfs.json');
    assert.equal(fs.existsSync(rfPath), true, `Missing ${rfPath}`);
    const rf = JSON.parse(fs.readFileSync(rfPath, 'utf8'));
    assert.equal(rf.hasBusyBox, false);
    const paths = rf.entries.map((e) => e.p);
    assert.equal(paths.some((p) => p.includes('busybox') || p === '/bin/ash'), false, `${id} must not contain BusyBox`);
    assert.equal(paths.includes('/bin/bash'), true, `${id} must ship /bin/bash`);
    assert.equal(paths.includes('/bin/ls'), true, `${id} must ship /bin/ls`);
  }
});

test('Phase 34.3.3: All six legacy RISC-V KDE manifests remain preserved', () => {
  for (const id of SIX_LEGACY) {
    assert.equal(fs.existsSync(`apps/web/public/manifests/${id}.json`), true, `Legacy manifest missing: ${id}`);
  }
});
