import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  computeSlotCrc32,
  createGuestBackup,
  selectRecoverySlot,
  validateDistroId,
  validateGuestPath,
  verifyGuestBackup,
  verifySlotPayload,
} from '../../runtime/storage/PersistentGuestStorage.ts';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

test('Phase 34.8.2.1: distroId and guest path validation blocks traversal and invalid namespaces', () => {
  assert.equal(validateDistroId('debian-wasm32'), 'debian-wasm32');
  assert.throws(() => validateDistroId('../escape'));
  assert.throws(() => validateDistroId(''));
  assert.equal(validateGuestPath('/home/weblinux/test.txt'), '/home/weblinux/test.txt');
  assert.throws(() => validateGuestPath('relative/path'));
  assert.throws(() => validateGuestPath('/home/../etc/passwd'));
  assert.throws(() => validateGuestPath('/home/bad\0path'));
});

test('Phase 34.8.2.2: A/B dual-slot CRC32 verification and crash-recovery rollback', () => {
  const baseA = {
    schemaVersion: 2,
    distroId: 'debian-wasm32',
    generation: 1,
    updatedAt: 1000,
    entries: [{ path: '/home/weblinux/a.txt', type: 'file', mode: 0o644, dataB64: 'QQ==' }],
    whiteouts: [],
  };
  const slotA = { ...baseA, crc32: computeSlotCrc32(baseA) };
  assert.ok(verifySlotPayload(slotA, 'debian-wasm32'));
  assert.equal(verifySlotPayload(slotA, 'alpine-wasm32'), null);

  // Simulate torn/corrupted generation 2 write in slot B -> must roll back cleanly to slot A
  const tornB = {
    schemaVersion: 2,
    distroId: 'debian-wasm32',
    generation: 2,
    updatedAt: 2000,
    entries: [],
    whiteouts: [],
    crc32: 0xdeadbeef,
  };
  const rec = selectRecoverySlot(slotA, tornB, 'debian-wasm32');
  assert.equal(rec.decision, 'recovered_rollback');
  assert.equal(rec.slot, 'a');
  assert.equal(rec.payload?.generation, 1);

  // Valid generation 2 in slot B -> selects slot B cleanly
  const baseB = { ...tornB };
  delete baseB.crc32;
  const validB = { ...baseB, crc32: computeSlotCrc32(baseB) };
  const rec2 = selectRecoverySlot(slotA, validB, 'debian-wasm32');
  assert.equal(rec2.decision, 'clean');
  assert.equal(rec2.slot, 'b');
  assert.equal(rec2.payload?.generation, 2);
});

test('Phase 34.8.2.3: backup bundle checksum and cross-distro isolation', () => {
  const entries = [{ path: '/home/weblinux/note.txt', type: 'file', mode: 0o644, dataB64: 'aGk=' }];
  const bundle = createGuestBackup('ubuntu-wasm32', entries, ['/home/weblinux/deleted.txt']);
  const verified = verifyGuestBackup(bundle, 'ubuntu-wasm32');
  assert.equal(verified.entries.length, 1);
  assert.throws(() => verifyGuestBackup(bundle, 'alpine-wasm32'), /mismatch/i);
  const tampered = { ...bundle, entries: [] };
  assert.throws(() => verifyGuestBackup(tampered, 'ubuntu-wasm32'), /checksum/i);
});

test('Phase 34.8.2.4: OPFS worker and provider integration files exist and enforce A/B slots & whiteouts', () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'apps', 'web', 'public', 'guest-storage-worker.js'), 'utf8');
  assert.match(workerSrc, /createSyncAccessHandle/);
  assert.match(workerSrc, /slot-a\.json/);
  assert.match(workerSrc, /slot-b\.json/);
  assert.match(workerSrc, /wal\.log/);

  const providerSrc = fs.readFileSync(path.join(ROOT, 'apps', 'web', 'public', 'wasm32-provider.js'), 'utf8');
  assert.match(providerSrc, /guest-storage-worker\.js/);
  assert.match(providerSrc, /whiteoutSet/);
});

test('Phase 34.8.2.5: Edge & Chrome 6-distro persistence, Stop/Start, reload, and browser restart E2E passed', () => {
  const rPath = path.join(ROOT, 'docs', 'phase34-8-2', 'results', 'persistence-e2e.json');
  assert.ok(fs.existsSync(rPath), 'persistence-e2e.json missing');
  const report = JSON.parse(fs.readFileSync(rPath, 'utf8'));
  for (const bName of ['edge', 'chrome']) {
    const b = report[bName];
    assert.equal(b.pageErrors.length, 0);
    assert.equal(b.reloadResults.length, 6);
    assert.ok(b.reloadResults.every((r) => r.persisted === true && r.isolated === true));
    assert.equal(b.stopStartPersisted, true);
    assert.equal(b.browserRestartPersisted, true);
  }
});
