import test from 'node:test';
import assert from 'node:assert/strict';
import { probeRuntimeCapabilities } from '../../runtime/capabilities/browserCapabilities.ts';

test('Phase 3.1: probeRuntimeCapabilities returns SUPPORTED/DEGRADED/UNAVAILABLE for all 9 capabilities', async () => {
  const report = await probeRuntimeCapabilities();
  const keys = [
    'webAssembly',
    'wasm64Memory64',
    'sharedArrayBuffer',
    'crossOriginIsolated',
    'webGL2',
    'webGPU',
    'opfs',
    'hardwareConcurrency',
    'storageQuota',
  ];
  const validStatuses = new Set(['SUPPORTED', 'DEGRADED', 'UNAVAILABLE']);
  for (const k of keys) {
    assert.ok(report[k], `Missing capability key ${k}`);
    assert.ok(validStatuses.has(report[k].status), `Invalid status for ${k}: ${report[k].status}`);
    assert.equal(typeof report[k].detail, 'string');
  }
  assert.equal(report.webAssembly.status, 'SUPPORTED');
  assert.equal(report.wasm64Memory64.status, 'SUPPORTED');
  assert.equal(report.sharedArrayBuffer.status, 'SUPPORTED');
});
