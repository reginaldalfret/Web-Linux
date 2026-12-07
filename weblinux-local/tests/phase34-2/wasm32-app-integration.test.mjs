import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';

test('Phase 34.2.1: wasm32-linux manifest and host runtime assets are staged', () => {
  const manifest = JSON.parse(fs.readFileSync('apps/web/public/manifests/wasm32-linux.json', 'utf8'));
  assert.equal(manifest.id, 'wasm32-linux');
  assert.equal(manifest.architecture, 'wasm32');
  assert.equal(manifest.validationStatus, 'experimental');
  assert.equal(manifest.integrity.kernelSha256, '3c2abcbf9e74709c689ec13ac478415b9d3b0957fbd793c8b2f05ecd195c3540');
  assert.equal(manifest.integrity.kernelSize, 45811002);
  assert.equal(manifest.integrity.initrdSha256, '0847aedc9f64a2da5a7e93e057c7848509db95d45315934ec7aca6f03149ba82');
  assert.equal(manifest.integrity.initrdSize, 3986821);

  assert.equal(fs.existsSync('apps/web/public/wasm32-host.html'), true);
  assert.equal(fs.existsSync('apps/web/public/wasm32-provider.js'), true);
});

test('Phase 34.2.2: ExecutionRouter routes wasm32-hwjs-linux and preserves existing 6 distro manifests', async () => {
  const router = new ExecutionRouter();
  const res = await router.route({
    schemaVersion: 1,
    appId: 'wasm32-busybox',
    binaryFormat: 'wasm32-hwjs-linux',
    isa: 'wasm32',
    abi: 'wasm32-hwjs-linux',
    sha256: '0847aedc9f64a2da5a7e93e057c7848509db95d45315934ec7aca6f03149ba82',
    preferredTarget: 'wasm32-hwjs',
    fallbackTarget: 'wasm32-hwjs',
  });
  assert.equal(res.selectedTarget, 'wasm32-hwjs');
  assert.equal(res.fallbackUsed, false);

  for (const id of ['debian-firefox', 'ubuntu-kde-epiphany', 'arch-kde', 'opensuse-tumbleweed-kde', 'fedora-kde', 'alpine-kde']) {
    assert.equal(fs.existsSync(`apps/web/public/manifests/${id}.json`), true, `Missing manifest for ${id}`);
  }
});
