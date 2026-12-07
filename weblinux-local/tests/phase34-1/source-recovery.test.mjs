import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runWasmBootPreflight } from '../../runtime/wasmLinux/WasmBootPreflight.ts';
import { validateToolchain } from '../../tools/wasm-linux-toolchain/validate-toolchain.mjs';

test('Phase 34.1 Source Recovery: manifest records recovered GitLab brintOS repos & SHAs', () => {
  const manifest = JSON.parse(fs.readFileSync('tools/wasm-linux-toolchain/toolchain-manifest.json', 'utf8'));
  assert.equal(manifest.schemaVersion, 2);
  assert.equal(manifest.phase, '34.1');
  assert.equal(manifest.targetArchitecture, 'wasm32-hwjs-linux-musl');

  const refs = manifest.upstreamReferences;
  assert.match(refs.brintosLinuxInTheBrowser.url, /^https:\/\/gitlab\.com\/brintos\/linux-in-the-browser\.git$/);
  assert.match(refs.brintosBrintium.url, /^https:\/\/gitlab\.com\/brintos\/toolchain\/brintium\.git$/);
  assert.match(refs.brintosHwjsCc.url, /^https:\/\/gitlab\.com\/brintos\/toolchain\/hwjs-cc\.git$/);
  assert.match(refs.brintosLlvm.url, /^https:\/\/gitlab\.com\/brintos\/toolchain\/llvm-project\.git$/);
  assert.match(refs.brintosLinux.url, /^https:\/\/gitlab\.com\/brintos\/packages\/modified\/linux\.git$/);
  assert.match(refs.brintosMusl.url, /^https:\/\/gitlab\.com\/brintos\/toolchain\/musl\.git$/);
  assert.match(refs.brintosBusybox.url, /^https:\/\/gitlab\.com\/brintos\/packages\/unmodified\/busybox\.git$/);
  assert.match(refs.brintosHardwarejs.url, /^https:\/\/gitlab\.com\/brintos\/hardwarejs\.git$/);

  for (const key of [
    'brintosLinuxInTheBrowser',
    'brintosBrintium',
    'brintosHwjsCc',
    'brintosLlvm',
    'brintosLinux',
    'brintosMusl',
    'brintosBusybox',
    'brintosHardwarejs',
  ]) {
    assert.match(refs[key].commit, /^[0-9a-f]{40}$/, `${key} commit must be a 40-char SHA`);
    assert.ok(refs[key].status.includes('recovered'), `${key} status must record recovery`);
  }
});

test('Phase 34.1 Toolchain Validator: upstreamBlocked is false after GitLab recovery', () => {
  const res = validateToolchain();
  assert.equal(res.manifestVersion, 2);
  assert.equal(res.upstreamBlocked, false);
  assert.equal(res.kernelArtifact.sha256Match, true);
});

test('Phase 34.1 WasmBootPreflight: passes on Node V8 and refuses when a feature is missing', () => {
  const pass = runWasmBootPreflight();
  assert.equal(pass.ok, true);
  assert.equal(pass.missing.length, 0);

  const fail = runWasmBootPreflight(() => false);
  assert.equal(fail.ok, false);
  assert.equal(fail.missing.length, 3);
  assert.match(fail.message, /shared-memory/);
});
