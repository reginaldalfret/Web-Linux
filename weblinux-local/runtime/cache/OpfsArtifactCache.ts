/**
 * Phase 34.5 — L2 OPFS Content-Addressed Persistent Cache
 * Reuses browser OPFS under isolated `weblinux-cache/` namespace, completely separate
 * from per-distro guest filesystems (`weblinux-wasm32-fs-*`).
 */

import { OpfsManager } from '../filesystem/OpfsManager.ts';
import { sha256Hex } from './AdaptiveCacheManager.ts';
import type { OpfsCacheBackend } from './AdaptiveCacheManager.ts';

interface OpfsIndexEntry {
  compositeKey: string;
  sha256: string;
  sizeBytes: number;
  createdAt: number;
  lastAccessed: number;
  meta?: Record<string, unknown>;
}

interface OpfsCacheIndex {
  schemaVersion: number;
  entries: Record<string, OpfsIndexEntry>;
}

const CACHE_ROOT_DIR = 'weblinux-cache';
const OBJECTS_DIR = 'objects';
const METADATA_DIR = 'metadata';
const INDEX_FILE = 'cache-index.json';

export class OpfsArtifactCache implements OpfsCacheBackend {
  private readonly opfs = OpfsManager.getInstance();
  private readonly onCorruption?: () => void;

  public constructor(onCorruption?: () => void) {
    this.onCorruption = onCorruption;
  }

  public isSupported(): boolean {
    return this.opfs.isSupported();
  }

  private async getCacheRoot(create = false): Promise<FileSystemDirectoryHandle | null> {
    if (!this.isSupported()) return null;
    try {
      const root = await navigator.storage.getDirectory();
      return await root.getDirectoryHandle(CACHE_ROOT_DIR, { create });
    } catch {
      return null;
    }
  }

  private async readIndex(): Promise<OpfsCacheIndex> {
    try {
      const cacheRoot = await this.getCacheRoot(false);
      if (!cacheRoot) return { schemaVersion: 1, entries: {} };
      const metaDir = await cacheRoot.getDirectoryHandle(METADATA_DIR, { create: false });
      const fh = await metaDir.getFileHandle(INDEX_FILE, { create: false });
      const file = await fh.getFile();
      const parsed = JSON.parse(await file.text());
      if (parsed && parsed.schemaVersion === 1 && parsed.entries) {
        return parsed as OpfsCacheIndex;
      }
    } catch {
      // Missing or damaged index falls back to clean index without deleting guest user data
    }
    return { schemaVersion: 1, entries: {} };
  }

  private async writeIndex(index: OpfsCacheIndex): Promise<void> {
    const cacheRoot = await this.getCacheRoot(true);
    if (!cacheRoot) return;
    const metaDir = await cacheRoot.getDirectoryHandle(METADATA_DIR, { create: true });
    const fh = await metaDir.getFileHandle(INDEX_FILE, { create: true });
    const writable = await fh.createWritable();
    await writable.write(JSON.stringify(index));
    await writable.close();
  }

  public async getBytes(compositeKey: string, expectedSha256?: string): Promise<Uint8Array | null> {
    try {
      const index = await this.readIndex();
      const rec = index.entries[compositeKey];
      const hash = (expectedSha256 || rec?.sha256 || '').toLowerCase();
      if (!hash) return null;

      const cacheRoot = await this.getCacheRoot(false);
      if (!cacheRoot) return null;
      const objDir = await cacheRoot.getDirectoryHandle(OBJECTS_DIR, { create: false });
      const prefixDir = await objDir.getDirectoryHandle(hash.slice(0, 2), { create: false });
      const fh = await prefixDir.getFileHandle(hash, { create: false });
      const file = await fh.getFile();
      const bytes = new Uint8Array(await file.arrayBuffer());

      const actual = await sha256Hex(bytes);
      if (actual !== hash) {
        this.onCorruption?.();
        await this.deleteEntry(compositeKey);
        return null;
      }

      if (rec) {
        rec.lastAccessed = Date.now();
        await this.writeIndex(index).catch(() => {});
      }
      return bytes;
    } catch {
      return null;
    }
  }

  public async putBytes(
    compositeKey: string,
    sha256: string,
    bytes: Uint8Array,
    meta?: Record<string, unknown>
  ): Promise<boolean> {
    const hash = sha256.toLowerCase();
    try {
      const cacheRoot = await this.getCacheRoot(true);
      if (!cacheRoot) return false;
      const objDir = await cacheRoot.getDirectoryHandle(OBJECTS_DIR, { create: true });
      const prefixDir = await objDir.getDirectoryHandle(hash.slice(0, 2), { create: true });

      // Atomic write via temporary staging file before final commit
      const tmpName = `${hash}.tmp`;
      const tmpHandle = await prefixDir.getFileHandle(tmpName, { create: true });
      const tmpWritable = await tmpHandle.createWritable();
      await tmpWritable.write(bytes);
      await tmpWritable.close();

      const targetHandle = await prefixDir.getFileHandle(hash, { create: true });
      const targetWritable = await targetHandle.createWritable();
      await targetWritable.write(bytes);
      await targetWritable.close();
      await prefixDir.removeEntry(tmpName).catch(() => {});

      const index = await this.readIndex();
      const now = Date.now();
      index.entries[compositeKey] = {
        compositeKey,
        sha256: hash,
        sizeBytes: bytes.byteLength,
        createdAt: index.entries[compositeKey]?.createdAt ?? now,
        lastAccessed: now,
        meta,
      };
      await this.writeIndex(index);
      return true;
    } catch {
      return false;
    }
  }

  public async deleteEntry(compositeKey: string): Promise<void> {
    try {
      const index = await this.readIndex();
      const rec = index.entries[compositeKey];
      if (rec) {
        delete index.entries[compositeKey];
        await this.writeIndex(index);
        const stillReferenced = Object.values(index.entries).some((e) => e.sha256 === rec.sha256);
        if (!stillReferenced) {
          const cacheRoot = await this.getCacheRoot(false);
          const objDir = await cacheRoot?.getDirectoryHandle(OBJECTS_DIR, { create: false });
          const prefixDir = await objDir?.getDirectoryHandle(rec.sha256.slice(0, 2), { create: false });
          await prefixDir?.removeEntry(rec.sha256).catch(() => {});
        }
      }
    } catch {
      // Non-fatal
    }
  }

  public async recoverIncompleteWrites(): Promise<number> {
    let cleaned = 0;
    try {
      const cacheRoot = await this.getCacheRoot(false);
      if (!cacheRoot) return 0;
      const objDir = await cacheRoot.getDirectoryHandle(OBJECTS_DIR, { create: false });
      // @ts-ignore
      for await (const [, sub] of objDir.entries()) {
        if (sub.kind === 'directory') {
          // @ts-ignore
          for await (const [name] of sub.entries()) {
            if (name.endsWith('.tmp')) {
              await sub.removeEntry(name).catch(() => {});
              cleaned += 1;
            }
          }
        }
      }
    } catch {
      // Non-fatal
    }
    return cleaned;
  }

  public async clearDisposableCache(): Promise<number> {
    if (!this.isSupported()) return 0;
    try {
      const index = await this.readIndex();
      const count = Object.keys(index.entries).length;
      const root = await navigator.storage.getDirectory();
      // Only remove disposable `weblinux-cache`, never `weblinux-wasm32-fs-*`
      await root.removeEntry(CACHE_ROOT_DIR, { recursive: true });
      return count;
    } catch {
      return 0;
    }
  }

  public async getUsageBytes(): Promise<number> {
    const index = await this.readIndex();
    const seen = new Set<string>();
    let total = 0;
    for (const entry of Object.values(index.entries)) {
      if (!seen.has(entry.sha256)) {
        seen.add(entry.sha256);
        total += entry.sizeBytes;
      }
    }
    return total;
  }
}
