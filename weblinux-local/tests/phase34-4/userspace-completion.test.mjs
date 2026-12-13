import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';

const SIX_WASM32 = [
  { id: 'debian-wasm32', libc: 'glibc' },
  { id: 'ubuntu-wasm32', libc: 'glibc' },
  { id: 'arch-wasm32', libc: 'glibc' },
  { id: 'fedora-wasm32', libc: 'glibc' },
  { id: 'opensuse-wasm32', libc: 'glibc' },
  { id: 'alpine-wasm32', libc: 'musl' },
];

const REQUIRED_BINS = [
  '/sbin/init',
  '/bin/bash',
  '/bin/ls',
  '/usr/bin/sed',
  '/usr/bin/grep',
  '/usr/bin/gawk',
  '/usr/bin/find',
  '/usr/bin/tar',
  '/usr/bin/gzip',
  '/usr/bin/xz',
  '/usr/bin/bzip2',
  '/usr/bin/diff',
  '/usr/bin/patch',
  '/usr/bin/make',
  '/usr/bin/which',
  '/usr/bin/git',
];

test('Phase 34.4.1: All six wasm32 distribution manifests route cleanly via wasm32-hwjs', async () => {
  const router = new ExecutionRouter();
  for (const { id } of SIX_WASM32) {
    const manifestPath = `apps/web/public/manifests/${id}.json`;
    assert.equal(fs.existsSync(manifestPath), true, `Missing manifest ${manifestPath}`);
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(m.architecture, 'wasm32');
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

test('Phase 34.4.2: Staged wasm32 rootfses are BusyBox-free and include complete GNU + Git + CPython userspace', (t) => {
  const base = 'D:/weblinux-disks/wasm32-distros';
  if (!fs.existsSync(base)) {
    t.skip(`External rootfs directory ${base} not staged`);
    return;
  }

  for (const { id, libc } of SIX_WASM32) {
    const rfPath = path.join(base, id, 'rootfs.json');
    const blobPath = path.join(base, id, 'blob');
    assert.equal(fs.existsSync(rfPath), true, `Missing ${rfPath}`);
    assert.equal(fs.existsSync(blobPath), true, `Missing ${blobPath}`);

    const rf = JSON.parse(fs.readFileSync(rfPath, 'utf8'));
    const stat = fs.statSync(blobPath);
    assert.equal(rf.hasBusyBox, false, `${id} must have hasBusyBox=false`);
    assert.equal(rf.blobBytes, stat.size, `${id} blobBytes mismatch`);

    const paths = new Set(rf.entries.map((e) => e.p));
    assert.equal(
      rf.entries.some((e) => e.p.includes('busybox') || e.p === '/bin/ash'),
      false,
      `${id} must contain zero BusyBox entries`
    );

    for (const bin of REQUIRED_BINS) {
      assert.equal(paths.has(bin), true, `${id} missing ${bin}`);
    }
    assert.equal(paths.has('/etc/profile'), true, `${id} missing /etc/profile`);

    if (libc === 'glibc') {
      assert.equal(paths.has('/usr/bin/python3'), true, `${id} missing /usr/bin/python3`);
      assert.equal(paths.has('/usr/lib/python3.12/json/__init__.py'), true, `${id} missing Python json stdlib`);
    }

    for (const e of rf.entries) {
      if (e.t === 'f') {
        assert.ok(e.o >= 0 && e.n >= 0 && e.o + e.n <= rf.blobBytes, `${id} invalid file slice for ${e.p}`);
      }
    }
  }
});
