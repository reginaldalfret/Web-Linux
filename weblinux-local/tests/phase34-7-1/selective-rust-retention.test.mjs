import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const DISTRO_BASE = 'D:/weblinux-disks/wasm32-distros';
const DISTROS = [
  'debian-wasm32',
  'ubuntu-wasm32',
  'arch-wasm32',
  'fedora-wasm32',
  'opensuse-wasm32',
  'alpine-wasm32',
];

const PRUNED_BINS = [
  '/usr/bin/rust-wasm32-smoke',
  '/usr/bin/rust-alloc-test',
  '/usr/bin/weblinux-rust-std-test',
  '/usr/bin/weblinux-info',
  '/usr/bin/weblinux-fs-check',
  '/usr/bin/weblinux-package-audit',
  '/usr/bin/weblinux-rust-bench',
  '/usr/bin/weblinux-c-bench',
  '/usr/bin/weblinux-c-calls-rust',
  '/usr/lib/libweblinux_c.so',
];

test('Phase 34.7.1.1: production rootfs bundles retain weblinux-verify and prune all test/demo/bench Rust artifacts', () => {
  for (const id of DISTROS) {
    const manifestPath = path.join(DISTRO_BASE, id, 'rootfs.json');
    const blobPath = path.join(DISTRO_BASE, id, 'blob');
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(m.hasBusyBox, false, `${id} must stay BusyBox-free`);
    assert.equal(fs.statSync(blobPath).size, m.blobBytes, `${id} blobBytes mismatch`);

    const paths = new Set(m.entries.map((e) => e.p));
    assert.ok(paths.has('/usr/bin/weblinux-verify'), `${id} missing retained /usr/bin/weblinux-verify`);
    assert.ok(paths.has('/bin/bash') || paths.has('/usr/bin/bash'), `${id} missing bash`);
    assert.ok(paths.has('/usr/bin/python3'), `${id} missing python3`);
    assert.ok(paths.has('/usr/bin/git'), `${id} missing git`);

    for (const removed of PRUNED_BINS) {
      assert.ok(!paths.has(removed), `${id} still contains pruned artifact ${removed}`);
    }
    for (const e of m.entries) {
      assert.ok(!e.p.endsWith('.hwjs-link.log'), `${id} still contains stray link log ${e.p}`);
    }
  }
});

test('Phase 34.7.1.2: SharedArtifactCache removes unused RustArtifactKey/makeRustArtifactKey', () => {
  const cacheSrc = fs.readFileSync(path.join(REPO, 'runtime', 'cache', 'SharedArtifactCache.ts'), 'utf8');
  assert.ok(!cacheSrc.includes('RustArtifactKey'), 'RustArtifactKey should be removed');
  assert.ok(!cacheSrc.includes('makeRustArtifactKey'), 'makeRustArtifactKey should be removed');
  assert.ok(cacheSrc.includes('makeLibcBinaryKey'), 'makeLibcBinaryKey must remain intact');
});
