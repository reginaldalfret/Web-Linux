import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('Phase 35.0.1: wasm32-provider enables framebuffer (wasm_drmfb) and virtioInput', () => {
  const src = fs.readFileSync(path.join(ROOT, 'apps', 'web', 'public', 'wasm32-provider.js'), 'utf8');
  assert.match(src, /framebuffer:/);
  assert.match(src, /virtioInput:/);
});

test('Phase 35.0.2: ABI/C++20 probe and Wayland compositor/client sources exist', () => {
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'phase35-0', 'p350_abi_probe.c')));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'phase35-0', 'p350_cxx_probe.cpp')));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'phase35-0', 'wayland', 'p350_wayland_proto.h')));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'phase35-0', 'wayland', 'p350_wayland_compositor.cpp')));
  assert.ok(fs.existsSync(path.join(ROOT, 'tools', 'phase35-0', 'wayland', 'p350_wayland_client.cpp')));
});

test('Phase 35.0.3: all 6 wasm32 rootfs bundles include p350-wayland-compositor and p350-wayland-client', () => {
  for (const id of ['debian-wasm32', 'ubuntu-wasm32', 'arch-wasm32', 'fedora-wasm32', 'opensuse-wasm32', 'alpine-wasm32']) {
    const m = JSON.parse(fs.readFileSync(path.join('D:/weblinux-disks/wasm32-distros', id, 'rootfs.json'), 'utf8'));
    const paths = new Set(m.entries.map((e) => e.p));
    assert.ok(paths.has('/usr/bin/p350-wayland-compositor'), `${id} missing p350-wayland-compositor`);
    assert.ok(paths.has('/usr/bin/p350-wayland-client'), `${id} missing p350-wayland-client`);
  }
});

test('Phase 35.0.4: 6-distro Wayland compositor+client E2E passed in Edge and Chrome', () => {
  const res = JSON.parse(fs.readFileSync(path.join(ROOT, 'docs', 'phase35-0', 'results', 'wayland-six-distros.json'), 'utf8'));
  for (const bName of ['edge', 'chrome']) {
    const b = res[bName];
    assert.equal(b.pageErrors.length, 0);
    assert.equal(b.results.length, 6);
    assert.ok(b.results.every((r) => r.waylandPassed === true));
  }
});
