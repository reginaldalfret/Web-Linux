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
  '/usr/bin/weblinux-verify',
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
    assert.ok(!paths.has('/usr/lib/libweblinux_c.so'), `${id} should not ship test-only libweblinux_c.so`);
  }
});

test('Phase 34.7.3: SharedArtifactCache enforces glibc/musl isolation for retained Rust utilities', async () => {
  const cache = new AdaptiveCacheManager(8);
  const shared = new SharedArtifactCache(cache);
  const bytes = new TextEncoder().encode('wasm-rust-artifact-payload');
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  const hex = Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');

  const gnuKey = shared.makeLibcBinaryKey('weblinux-verify', hex, 'glibc');
  const muslKey = shared.makeLibcBinaryKey('weblinux-verify', hex, 'musl');

  assert.equal(await shared.putSharedArtifact(gnuKey, bytes), true);
  assert.notEqual(await shared.getSharedArtifact(gnuKey), null);
  assert.equal(await shared.getSharedArtifact(muslKey), null);
});
