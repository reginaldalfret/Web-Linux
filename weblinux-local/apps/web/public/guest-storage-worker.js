/* eslint-disable no-restricted-globals */
/**
 * Phase 34.8.2 — Dedicated OPFS Guest Storage Worker
 *
 * Uses synchronous FileSystemSyncAccessHandle (when available in worker context)
 * with createWritable() fallback, dual-slot A/B atomic commits, WAL intent logging,
 * and IEEE 802.3 CRC32 verification.
 */

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

const VALID_DISTRO_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function computeSlotCrc32(payload) {
  const canonical = JSON.stringify({
    schemaVersion: payload.schemaVersion,
    distroId: payload.distroId,
    generation: payload.generation,
    updatedAt: payload.updatedAt,
    entries: payload.entries,
    whiteouts: payload.whiteouts,
  });
  return crc32(encoder.encode(canonical));
}

function verifySlot(raw, distroId) {
  if (!raw || typeof raw !== 'object') return null;
  if (
    raw.schemaVersion !== 2 ||
    raw.distroId !== distroId ||
    typeof raw.generation !== 'number' ||
    !Number.isInteger(raw.generation) ||
    raw.generation < 1 ||
    typeof raw.updatedAt !== 'number' ||
    !Array.isArray(raw.entries) ||
    !Array.isArray(raw.whiteouts) ||
    typeof raw.crc32 !== 'number'
  ) {
    return null;
  }
  const expected = computeSlotCrc32(raw);
  return (raw.crc32 >>> 0) === (expected >>> 0) ? raw : null;
}

async function writeFileAtomicSyncOrAsync(dirHandle, fileName, text) {
  const bytes = encoder.encode(text);
  const fh = await dirHandle.getFileHandle(fileName, { create: true });
  if (typeof fh.createSyncAccessHandle === 'function') {
    const access = await fh.createSyncAccessHandle();
    try {
      access.truncate(0);
      access.write(bytes, { at: 0 });
      access.flush();
    } finally {
      access.close();
    }
    return;
  }
  const writable = await fh.createWritable();
  await writable.write(bytes);
  await writable.close();
}

async function readJsonSafe(dirHandle, fileName) {
  try {
    const fh = await dirHandle.getFileHandle(fileName, { create: false });
    if (typeof fh.createSyncAccessHandle === 'function') {
      const access = await fh.createSyncAccessHandle();
      try {
        const size = access.getSize();
        if (size === 0) return null;
        const buf = new Uint8Array(size);
        access.read(buf, { at: 0 });
        return JSON.parse(decoder.decode(buf));
      } finally {
        access.close();
      }
    }
    const file = await fh.getFile();
    const txt = await file.text();
    return txt ? JSON.parse(txt) : null;
  } catch {
    return null;
  }
}

async function getDistroDir(distroId, create) {
  const root = await navigator.storage.getDirectory();
  const wl = await root.getDirectoryHandle('weblinux', { create });
  const gs = await wl.getDirectoryHandle('guest-storage', { create });
  if (create) {
    await writeFileAtomicSyncOrAsync(
      gs,
      'format-version.json',
      JSON.stringify({ schemaVersion: 2, engine: 'weblinux-opfs-guest-fs' })
    );
  }
  const distros = await gs.getDirectoryHandle('distributions', { create });
  return await distros.getDirectoryHandle(distroId, { create });
}

let state = {
  distroId: null,
  dirHandle: null,
  activeSlot: 'none',
  generation: 0,
};

async function handleInitAndLoad(distroId) {
  if (!VALID_DISTRO_RE.test(distroId)) {
    throw new Error(`Invalid distroId: ${distroId}`);
  }
  const dir = await getDistroDir(distroId, true);
  state.distroId = distroId;
  state.dirHandle = dir;

  const rawA = await readJsonSafe(dir, 'slot-a.json');
  const rawB = await readJsonSafe(dir, 'slot-b.json');
  const wal = await readJsonSafe(dir, 'wal.log');

  const validA = verifySlot(rawA, distroId);
  const validB = verifySlot(rawB, distroId);

  let selected = null;
  let activeSlot = 'none';
  let decision = 'uninitialized';

  if (validA && validB) {
    if (validA.generation >= validB.generation) {
      selected = validA;
      activeSlot = 'a';
    } else {
      selected = validB;
      activeSlot = 'b';
    }
    decision = wal && wal.inProgress ? 'recovered_rollback' : 'clean';
  } else if (validA) {
    selected = validA;
    activeSlot = 'a';
    decision = rawB !== null || (wal && wal.inProgress) ? 'recovered_rollback' : 'clean';
  } else if (validB) {
    selected = validB;
    activeSlot = 'b';
    decision = rawA !== null || (wal && wal.inProgress) ? 'recovered_rollback' : 'clean';
  } else if (rawA !== null || rawB !== null) {
    decision = 'corrupted';
  }

  // Fallback migration from legacy Phase 34.2 state.json if v2 is uninitialized
  if (!selected && decision === 'uninitialized') {
    try {
      const root = await navigator.storage.getDirectory();
      const legacyDir = await root.getDirectoryHandle(`weblinux-wasm32-fs-${distroId}`, { create: false });
      const legacy = await readJsonSafe(legacyDir, 'state.json');
      if (legacy && Array.isArray(legacy.entries) && legacy.entries.length > 0) {
        const migrated = await handleCommit(distroId, legacy.entries, []);
        return {
          entries: legacy.entries,
          whiteouts: [],
          generation: migrated.generation,
          activeSlot: migrated.activeSlot,
          decision: 'clean',
          migratedFromLegacy: true,
        };
      }
    } catch {
      // No legacy state present
    }
  }

  state.activeSlot = activeSlot;
  state.generation = selected ? selected.generation : 0;

  if (wal && wal.inProgress) {
    await writeFileAtomicSyncOrAsync(dir, 'wal.log', JSON.stringify({ inProgress: false, recoveredAt: Date.now(), activeSlot }));
  }

  return {
    entries: selected ? selected.entries : [],
    whiteouts: selected ? selected.whiteouts : [],
    generation: state.generation,
    activeSlot,
    decision,
    migratedFromLegacy: false,
  };
}

async function handleCommit(distroId, entries, whiteouts) {
  if (!VALID_DISTRO_RE.test(distroId)) {
    throw new Error(`Invalid distroId: ${distroId}`);
  }
  const dir = state.distroId === distroId && state.dirHandle ? state.dirHandle : await getDistroDir(distroId, true);
  state.distroId = distroId;
  state.dirHandle = dir;

  const nextGen = state.generation + 1;
  const targetSlot = state.activeSlot === 'a' ? 'b' : 'a';
  const slotFile = targetSlot === 'a' ? 'slot-a.json' : 'slot-b.json';

  await writeFileAtomicSyncOrAsync(
    dir,
    'wal.log',
    JSON.stringify({ inProgress: true, targetSlot, generation: nextGen, startedAt: Date.now() })
  );

  const payload = {
    schemaVersion: 2,
    distroId,
    generation: nextGen,
    updatedAt: Date.now(),
    entries: Array.isArray(entries) ? entries : [],
    whiteouts: Array.isArray(whiteouts) ? whiteouts : [],
  };
  payload.crc32 = computeSlotCrc32(payload);

  await writeFileAtomicSyncOrAsync(dir, slotFile, JSON.stringify(payload));
  await writeFileAtomicSyncOrAsync(
    dir,
    'active-slot.json',
    JSON.stringify({ activeSlot: targetSlot, generation: nextGen, updatedAt: payload.updatedAt })
  );
  await writeFileAtomicSyncOrAsync(
    dir,
    'wal.log',
    JSON.stringify({ inProgress: false, activeSlot: targetSlot, generation: nextGen, committedAt: Date.now() })
  );

  state.activeSlot = targetSlot;
  state.generation = nextGen;

  return {
    ok: true,
    activeSlot: targetSlot,
    generation: nextGen,
    count: payload.entries.length,
    whiteoutCount: payload.whiteouts.length,
    updatedAt: payload.updatedAt,
  };
}

self.addEventListener('message', async (ev) => {
  const msg = ev.data;
  if (!msg || typeof msg !== 'object' || typeof msg.id !== 'number') return;
  try {
    if (msg.type === 'load') {
      const res = await handleInitAndLoad(msg.distroId);
      self.postMessage({ id: msg.id, ok: true, result: res });
    } else if (msg.type === 'commit') {
      const res = await handleCommit(msg.distroId, msg.entries, msg.whiteouts);
      self.postMessage({ id: msg.id, ok: true, result: res });
    } else if (msg.type === 'clear') {
      const root = await navigator.storage.getDirectory();
      try {
        const wl = await root.getDirectoryHandle('weblinux', { create: false });
        const gs = await wl.getDirectoryHandle('guest-storage', { create: false });
        const distros = await gs.getDirectoryHandle('distributions', { create: false });
        await distros.removeEntry(msg.distroId, { recursive: true });
      } catch {}
      state = { distroId: null, dirHandle: null, activeSlot: 'none', generation: 0 };
      self.postMessage({ id: msg.id, ok: true, result: { cleared: true } });
    } else {
      self.postMessage({ id: msg.id, ok: false, error: `Unknown op: ${String(msg.type)}` });
    }
  } catch (err) {
    self.postMessage({
      id: msg.id,
      ok: false,
      name: err && err.name ? err.name : 'Error',
      error: err && err.message ? err.message : String(err),
    });
  }
});
