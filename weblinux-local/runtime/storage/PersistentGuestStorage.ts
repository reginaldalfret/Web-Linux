/**
 * Phase 34.8.2 — Persistent Guest Storage Engine (OPFS Dual-Slot A/B + CRC32 + WAL)
 *
 * Isolates writable guest data per distribution under:
 *   OPFS/weblinux/guest-storage/distributions/<distroId>/
 *     - slot-a.json
 *     - slot-b.json
 *     - active-slot.json
 *     - wal.log
 *
 * Completely separated from disposable Adaptive Cache Engine artifacts (weblinux-cache-v1/).
 */

import { crc32 } from './OpfsDurability.ts';

export type StorageStatus =
  | 'available'
  | 'initializing'
  | 'ready'
  | 'saving'
  | 'recovering'
  | 'storage_full'
  | 'error'
  | 'unsupported';

export interface PersistedGuestEntry {
  path: string;
  type: 'dir' | 'file' | 'symlink';
  mode: number;
  mtimeSec?: number;
  dataB64?: string;
  target?: string;
}

export interface PersistedSlotPayload {
  schemaVersion: 2;
  distroId: string;
  generation: number;
  updatedAt: number;
  entries: PersistedGuestEntry[];
  whiteouts: string[];
  crc32: number;
}

export interface GuestStorageDiagnostics {
  distroId: string;
  status: StorageStatus;
  available: boolean;
  persistedOriginGranted: boolean | null;
  activeSlot: 'a' | 'b' | 'none';
  generation: number;
  entryCount: number;
  whiteoutCount: number;
  usedBytes: number;
  quotaBytes: number;
  pendingWrites: number;
  lastCommitAt: number | null;
  lastRecoveryAt: number | null;
  lastRecoveryDecision: 'clean' | 'recovered_rollback' | 'uninitialized' | 'corrupted';
  lastError: string | null;
}

export interface GuestBackupBundle {
  format: 'weblinux-guest-backup-v2';
  distroId: string;
  schemaVersion: 2;
  createdAt: number;
  entries: PersistedGuestEntry[];
  whiteouts: string[];
  crc32: number;
}

const VALID_DISTRO_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;

export function validateDistroId(distroId: string): string {
  if (!VALID_DISTRO_RE.test(distroId)) {
    throw new Error(`Invalid distribution storage namespace: ${distroId}`);
  }
  return distroId;
}

export function validateGuestPath(guestPath: string): string {
  if (typeof guestPath !== 'string' || !guestPath.startsWith('/') || guestPath.includes('\0')) {
    throw new Error(`Invalid guest path: ${String(guestPath)}`);
  }
  const parts = guestPath.split('/').filter((p) => p.length > 0 && p !== '.');
  if (parts.includes('..')) {
    throw new Error(`Path traversal rejected in guest path: ${guestPath}`);
  }
  return '/' + parts.join('/');
}

export function computeSlotCrc32(payload: Omit<PersistedSlotPayload, 'crc32'>): number {
  const canonical = JSON.stringify({
    schemaVersion: payload.schemaVersion,
    distroId: payload.distroId,
    generation: payload.generation,
    updatedAt: payload.updatedAt,
    entries: payload.entries,
    whiteouts: payload.whiteouts,
  });
  return crc32(new TextEncoder().encode(canonical));
}

export function verifySlotPayload(raw: unknown, expectedDistroId: string): PersistedSlotPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<PersistedSlotPayload>;
  if (
    obj.schemaVersion !== 2 ||
    obj.distroId !== expectedDistroId ||
    typeof obj.generation !== 'number' ||
    !Number.isInteger(obj.generation) ||
    obj.generation < 1 ||
    typeof obj.updatedAt !== 'number' ||
    !Array.isArray(obj.entries) ||
    !Array.isArray(obj.whiteouts) ||
    typeof obj.crc32 !== 'number'
  ) {
    return null;
  }
  const expected = computeSlotCrc32({
    schemaVersion: 2,
    distroId: obj.distroId,
    generation: obj.generation,
    updatedAt: obj.updatedAt,
    entries: obj.entries,
    whiteouts: obj.whiteouts,
  });
  if ((obj.crc32 >>> 0) !== (expected >>> 0)) {
    return null;
  }
  return obj as PersistedSlotPayload;
}

export function selectRecoverySlot(
  slotA: unknown,
  slotB: unknown,
  expectedDistroId: string
): {
  decision: 'clean' | 'recovered_rollback' | 'uninitialized' | 'corrupted';
  slot: 'a' | 'b' | 'none';
  payload: PersistedSlotPayload | null;
} {
  const validA = verifySlotPayload(slotA, expectedDistroId);
  const validB = verifySlotPayload(slotB, expectedDistroId);

  if (validA && validB) {
    return validA.generation >= validB.generation
      ? { decision: 'clean', slot: 'a', payload: validA }
      : { decision: 'clean', slot: 'b', payload: validB };
  }
  if (validA) {
    return {
      decision: slotB != null ? 'recovered_rollback' : 'clean',
      slot: 'a',
      payload: validA,
    };
  }
  if (validB) {
    return {
      decision: slotA != null ? 'recovered_rollback' : 'clean',
      slot: 'b',
      payload: validB,
    };
  }
  if (slotA == null && slotB == null) {
    return { decision: 'uninitialized', slot: 'none', payload: null };
  }
  return { decision: 'corrupted', slot: 'none', payload: null };
}

export function createGuestBackup(
  distroId: string,
  entries: PersistedGuestEntry[],
  whiteouts: string[]
): GuestBackupBundle {
  const id = validateDistroId(distroId);
  const cleanEntries = entries.map((e) => ({ ...e, path: validateGuestPath(e.path) }));
  const cleanWhiteouts = whiteouts.map((w) => validateGuestPath(w));
  const base = {
    format: 'weblinux-guest-backup-v2' as const,
    distroId: id,
    schemaVersion: 2 as const,
    createdAt: Date.now(),
    entries: cleanEntries,
    whiteouts: cleanWhiteouts,
  };
  const checksum = crc32(new TextEncoder().encode(JSON.stringify(base)));
  return { ...base, crc32: checksum };
}

export function verifyGuestBackup(bundle: unknown, targetDistroId: string): GuestBackupBundle {
  if (!bundle || typeof bundle !== 'object') {
    throw new Error('Invalid backup bundle');
  }
  const b = bundle as Partial<GuestBackupBundle>;
  if (b.format !== 'weblinux-guest-backup-v2' || b.schemaVersion !== 2) {
    throw new Error('Unsupported backup format');
  }
  if (b.distroId !== targetDistroId) {
    throw new Error(`Backup distro mismatch: expected ${targetDistroId}, got ${String(b.distroId)}`);
  }
  if (!Array.isArray(b.entries) || !Array.isArray(b.whiteouts) || typeof b.crc32 !== 'number') {
    throw new Error('Malformed backup payload');
  }
  const expected = crc32(
    new TextEncoder().encode(
      JSON.stringify({
        format: b.format,
        distroId: b.distroId,
        schemaVersion: b.schemaVersion,
        createdAt: b.createdAt,
        entries: b.entries,
        whiteouts: b.whiteouts,
      })
    )
  );
  if ((b.crc32 >>> 0) !== (expected >>> 0)) {
    throw new Error('Backup checksum verification failed');
  }
  return b as GuestBackupBundle;
}
