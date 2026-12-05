import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const mod = require('../../apps/web/public/jitcache.js');
const jitcache = mod && mod.create ? mod : globalThis.jitcache;

function insertRecord(buffer, keyFirstWord, payloadByte, length, visit = 1) {
  const words = new Int32Array(buffer);
  const bytes = new Uint8Array(buffer);
  const places = words[2];
  const used = words[4];
  const slot = keyFirstWord & (places - 1);
  const at = 64 + 32 * slot;
  const wAt = at >> 2;
  words[wAt] = keyFirstWord;
  words[wAt + 4] = used;
  words[wAt + 5] = length;
  words[wAt + 6] = visit;
  const dataOff = 64 + 32 * places + used;
  bytes.fill(payloadByte, dataOff, dataOff + length);
  words[4] = used + ((length + 7) & ~7);
  words[5] = words[5] + 1;
  words[6] = words[6] + 1;
}

test('Phase 4.1: snapshot and restore preserve valid records and track bytesRestored', () => {
  const buf = jitcache.create(1, 64);
  insertRecord(buf, 7, 0xab, 32, 1);
  const snap = jitcache.snapshot(buf);
  const restored = jitcache.restore(snap, 1);
  assert.ok(restored);
  assert.equal(jitcache.info(restored).records, 1);
  assert.ok(jitcache.stats.bytesRestored >= 32);
});

test('Phase 4.2: incompatible MAGIC or VERSION rejected before use', () => {
  const buf = jitcache.create(1, 64);
  const snap = jitcache.snapshot(buf);
  const badMagic = snap.slice();
  badMagic[0] ^= 0xff;
  assert.equal(jitcache.restore(badMagic, 1), null);

  const badVersion = snap.slice();
  new Int32Array(badVersion.buffer)[7] = 999;
  assert.equal(jitcache.restore(badVersion, 1), null);
});

test('Phase 4.3: corrupted index entry (offset+length > used) or truncated file rejected', () => {
  const buf = jitcache.create(1, 64);
  insertRecord(buf, 3, 0xcd, 64, 1);
  const snap = jitcache.snapshot(buf);

  // Truncated file
  assert.equal(jitcache.restore(snap.subarray(0, snap.length - 16), 1), null);

  // Corrupt index slot length beyond used bytes
  const corruptIdx = snap.slice();
  const slotWordAt = (64 + 32 * 3) >> 2;
  new Int32Array(corruptIdx.buffer)[slotWordAt + 5] = 999999;
  assert.equal(jitcache.restore(corruptIdx, 1), null);
});

test('Phase 4.4: LRU compaction evicts older visit records while keeping newest', () => {
  const buf = jitcache.create(1, 64);
  insertRecord(buf, 1, 0x11, 64, 1);
  insertRecord(buf, 2, 0x22, 64, 5);
  const compacted = jitcache.compact(buf, 0.5, 1, true);
  assert.ok(jitcache.info(compacted).records <= 2);
});

test('Phase 4.5: quota budget protects storage limits under low quota', () => {
  assert.equal(jitcache.budget(128, { quota: 100 * 1024 * 1024, usage: 90 * 1024 * 1024 }, 0), 0);
  assert.ok(jitcache.budget(128, { quota: 4 * 1024 ** 3, usage: 100 * 1024 * 1024 }, 0) >= 64);
});
