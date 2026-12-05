import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OPFS_META_SLOT_SIZE,
  OPFS_META_TOTAL_SIZE,
  crc32,
  encodeMetaSlot,
  mapSlotOffset,
  selectCrashSafeRecovery,
} from '../../runtime/storage/OpfsDurability.ts';

const HEADING_SIZE = 64;
const PIECE_COUNT = 16;
const PIECE_SIZE = 4096;
const MAP_BYTES = PIECE_COUNT * 4;

class FaultInjectedDisk {
  constructor() {
    this.meta = new Uint8Array(OPFS_META_TOTAL_SIZE);
    this.map = new Uint8Array(HEADING_SIZE + 2 * MAP_BYTES);
    this.data = new Uint8Array(0);
    this.gen = 2;
    this.places = 0;
    this.place = new Uint32Array(PIECE_COUNT);
    this.quotaBytes = Infinity;
  }

  initClean() {
    const mapBytes = new Uint8Array(this.place.buffer, this.place.byteOffset, this.place.byteLength);
    const mapCrc = crc32(mapBytes);
    this.map.set(mapBytes, mapSlotOffset(HEADING_SIZE, MAP_BYTES, this.gen));
    const slot0 = encodeMetaSlot({
      generation: this.gen,
      dirty: false,
      places: 0,
      mapCrc32: mapCrc,
      pieceCount: PIECE_COUNT,
      pieceSize: PIECE_SIZE,
    });
    this.meta.set(slot0, (this.gen % 2) * OPFS_META_SLOT_SIZE);
  }

  commitWithFault(newPlace, faultAt = null) {
    const nextGen = (this.gen + 1) >>> 0;
    const slotOff = (nextGen % 2) * OPFS_META_SLOT_SIZE;
    const mapOff = mapSlotOffset(HEADING_SIZE, MAP_BYTES, nextGen);
    const newBytes = new Uint8Array(newPlace.buffer, newPlace.byteOffset, newPlace.byteLength);
    const mapCrc = crc32(newBytes);

    if (this.data.byteLength + this.map.byteLength + this.meta.byteLength > this.quotaBytes) {
      const err = new Error('QuotaExceededError: simulated storage full');
      err.name = 'QuotaExceededError';
      throw err;
    }

    if (faultAt === 'after_data_flush') throw new Error('FAULT: after_data_flush');

    const dirtySlot = encodeMetaSlot({
      generation: nextGen,
      dirty: true,
      places: newPlace.reduce((m, v) => Math.max(m, v), 0),
      mapCrc32: mapCrc,
      pieceCount: PIECE_COUNT,
      pieceSize: PIECE_SIZE,
    });
    this.meta.set(dirtySlot, slotOff);
    if (faultAt === 'after_dirty_meta') throw new Error('FAULT: after_dirty_meta');

    if (faultAt === 'during_map_write') {
      // Partial overwrite of the inactive map slot only
      this.map.set(newBytes.subarray(0, Math.floor(newBytes.length / 2)), mapOff);
      throw new Error('FAULT: during_map_write');
    }
    this.map.set(newBytes, mapOff);
    if (faultAt === 'after_map_flush') throw new Error('FAULT: after_map_flush');

    const cleanSlot = encodeMetaSlot({
      generation: nextGen,
      dirty: false,
      places: newPlace.reduce((m, v) => Math.max(m, v), 0),
      mapCrc32: mapCrc,
      pieceCount: PIECE_COUNT,
      pieceSize: PIECE_SIZE,
    });
    if (faultAt === 'during_clean_meta') {
      this.meta.set(cleanSlot.subarray(0, 16), slotOff);
      throw new Error('FAULT: during_clean_meta');
    }

    this.meta.set(cleanSlot, slotOff);
    this.place.set(newPlace);
    this.gen = nextGen;
  }

  recover() {
    return selectCrashSafeRecovery(
      this.meta,
      (gen) => {
        const off = mapSlotOffset(HEADING_SIZE, MAP_BYTES, gen);
        return off + MAP_BYTES <= this.map.byteLength ? this.map.slice(off, off + MAP_BYTES) : null;
      },
      PIECE_COUNT,
      PIECE_SIZE
    );
  }
}

test('Phase 2.1: normal read/write commit advances generation cleanly', () => {
  const d = new FaultInjectedDisk();
  d.initClean();
  const p3 = new Uint32Array(PIECE_COUNT);
  p3[0] = 1;
  p3[5] = 2;
  d.commitWithFault(p3, null);
  const rec = d.recover();
  assert.equal(rec.status, 'clean');
  assert.equal(rec.activeGeneration, 3);
  const recovered = new Uint32Array(rec.mapBytes.buffer, rec.mapBytes.byteOffset, PIECE_COUNT);
  assert.equal(recovered[0], 1);
  assert.equal(recovered[5], 2);
});

for (const fault of [
  'after_data_flush',
  'after_dirty_meta',
  'during_map_write',
  'after_map_flush',
  'during_clean_meta',
]) {
  test(`Phase 2.2: forced interruption at ${fault} rolls back to exact prior map`, () => {
    const d = new FaultInjectedDisk();
    d.initClean();
    const p3 = new Uint32Array(PIECE_COUNT);
    p3[0] = 1;
    p3[2] = 2;
    d.commitWithFault(p3, null);

    const p4 = new Uint32Array(p3);
    p4[0] = 99;
    p4[7] = 3;
    assert.throws(() => d.commitWithFault(p4, fault));

    // Repeated recovery attempts must deterministically return clean Gen 3 with exact Gen 3 map
    for (let attempt = 0; attempt < 3; attempt++) {
      const rec = d.recover();
      assert.equal(rec.activeGeneration, 3);
      assert.ok(rec.status === 'clean' || rec.status === 'recovered_rollback');
      const recovered = new Uint32Array(rec.mapBytes.buffer, rec.mapBytes.byteOffset, PIECE_COUNT);
      assert.equal(recovered[0], 1);
      assert.equal(recovered[2], 2);
      assert.equal(recovered[7], 0);
    }
  });
}

test('Phase 2.3: corrupted map CRC across all clean generations is rejected (never silently accepted)', () => {
  const d = new FaultInjectedDisk();
  d.initClean();
  const p3 = new Uint32Array(PIECE_COUNT);
  p3[1] = 1;
  d.commitWithFault(p3, null);

  // Corrupt both map slots
  d.map[mapSlotOffset(HEADING_SIZE, MAP_BYTES, 2)] ^= 0xff;
  d.map[mapSlotOffset(HEADING_SIZE, MAP_BYTES, 3)] ^= 0xff;
  const rec = d.recover();
  assert.equal(rec.status, 'corrupted');
  assert.equal(rec.mapBytes, null);
});

test('Phase 2.4: corrupted metadata slot CRC falls back to clean sibling or rejects if both corrupt', () => {
  const d = new FaultInjectedDisk();
  d.initClean();
  const p3 = new Uint32Array(PIECE_COUNT);
  p3[1] = 1;
  d.commitWithFault(p3, null);

  // Corrupt gen 3 slot (slot 1) -> must roll back to gen 2
  d.meta[1 * OPFS_META_SLOT_SIZE + 5] ^= 0xaa;
  const rec1 = d.recover();
  assert.equal(rec1.status, 'recovered_rollback');
  assert.equal(rec1.activeGeneration, 2);

  // Corrupt gen 2 slot as well -> uninitialized/rejected
  d.meta[5] ^= 0xaa;
  const rec2 = d.recover();
  assert.equal(rec2.mapBytes, null);
});

test('Phase 2.5: missing metadata / empty OPFS files and quota exhaustion handled cleanly', () => {
  const empty = selectCrashSafeRecovery(new Uint8Array(0), () => null, PIECE_COUNT, PIECE_SIZE);
  assert.equal(empty.status, 'uninitialized');
  assert.equal(empty.mapBytes, null);

  const d = new FaultInjectedDisk();
  d.initClean();
  d.quotaBytes = 100;
  const p3 = new Uint32Array(PIECE_COUNT);
  assert.throws(() => d.commitWithFault(p3, null), (err) => err.name === 'QuotaExceededError');
});
