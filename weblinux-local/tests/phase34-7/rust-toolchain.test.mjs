import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { SharedArtifactCache } from '../../runtime/cache/SharedArtifactCache.ts';
import { AdaptiveCacheManager } from '../../runtime/cache/AdaptiveCacheManager.ts';

const REPO = 'E:/Web-Linux/weblinux-local';
const DISTRO_BASE = 'D:/weblinux-disks/wasm32-distros';
const DISTROS = [
  'debian-wasm32',
  'ubuntu-wasm32',
  'arch-wasm32',
  'fedora-wasm32',
  'opensuse-wasm32',
  'alpine-wasm32',
];
const RUST_BINS = [
  '/usr/bin/rust-wasm32-smoke',
  '/usr/bin/rust-alloc-test',
  '/usr/bin/weblinux-rust-std-test',
  '/usr/bin/weblinux-info',
  '/usr/bin/weblinux-verify',
  '/usr/bin/weblinux-fs-check',
  '/usr/bin/weblinux-package-audit',
  '/usr/bin/weblinux-rust-bench',
  '/usr/bin/weblinux-c-bench',
  '/usr/bin/weblinux-c-calls-rust',
];

test('Phase 34.7.1: custom GNU and musl Rust target JSONs and linker driver exist', () => {
  const gnu = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/rust-wasm32/targets/wasm32-hwjs-linux-gnu.json'), 'utf8'));
  const musl = JSON.parse(fs.readFileSync(path.join(REPO, 'tools/rust-wasm32/targets/wasm32-hwjs-linux-musl.json'), 'utf8'));
  assert.equal(gnu.arch, 'wasm32');
  assert.equal(gnu.os, 'linux');
  assert.equal(gnu.env, 'gnu');
  assert.equal(gnu.vendor, 'hwjs');
  assert.equal(musl.arch, 'wasm32');
  assert.equal(musl.os, 'linux');
  assert.equal(musl.env, 'musl');
  assert.equal(musl.vendor, 'hwjs');
  assert.ok(fs.existsSync(path.join(REPO, 'tools/rust-wasm32/bin/brint-rust-ld')));
});

test('Phase 34.7.2: all 6 repacked rootfses include Rust executables, stay BusyBox-free, and isolate glibc/musl', () => {
  for (const id of DISTROS) {
    const manifestPath = path.join(DISTRO_BASE, id, 'rootfs.json');
    assert.ok(fs.existsSync(manifestPath), `Missing ${manifestPath}`);
    const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    assert.equal(m.hasBusyBox, false, `${id} must remain BusyBox-free`);
    const paths = new Set(m.entries.map((e) => e.p));
    for (const bin of RUST_BINS) {
      assert.ok(paths.has(bin), `${id} missing ${bin}`);
    }
    if (id === 'alpine-wasm32') {
      assert.ok(!paths.has('/usr/lib/libweblinux_c.so'), 'musl Alpine must not receive glibc libweblinux_c.so');
    } else {
      assert.ok(paths.has('/usr/lib/libweblinux_c.so'), `${id} missing glibc /usr/lib/libweblinux_c.so`);
    }
  }
});

test('Phase 34.7.3: SharedArtifactCache enforces glibc/musl isolation for Rust artifacts', async () => {
  const cache = new AdaptiveCacheManager(8);
  const shared = new SharedArtifactCache(cache);
  const bytes = new TextEncoder().encode('wasm-rust-artifact-payload');
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const gnuKey = shared.makeRustArtifactKey({
    artifactName: 'weblinux-info',
    kind: 'executable',
    rustVersion: '1.98.0-nightly-2026-05-25',
    llvmVersion: '22.1.6',
    targetSpecHash: 'abcd1234',
    libc: 'glibc',
    abiVersion: 'wasm32-hwjs-linux-6.12',
    coroutinizeRev: 'c6b2097',
    optLevel: 's',
    sha256: hex,
  });
  const muslKey = shared.makeRustArtifactKey({
    artifactName: 'weblinux-info',
    kind: 'executable',
    rustVersion: '1.98.0-nightly-2026-05-25',
    llvmVersion: '22.1.6',
    targetSpecHash: 'efgh5678',
    libc: 'musl',
    abiVersion: 'wasm32-hwjs-linux-6.12',
    coroutinizeRev: 'c6b2097',
    optLevel: 's',
    sha256: hex,
  });

  assert.equal(await shared.putSharedArtifact(gnuKey, bytes), true);
  assert.notEqual(await shared.getSharedArtifact(gnuKey), null);
  assert.equal(await shared.getSharedArtifact(muslKey), null);
});
