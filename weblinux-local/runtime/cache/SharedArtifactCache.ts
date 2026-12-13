/**
 * Phase 34.5 — L3 Shared Immutable Artifact & Package Cache
 * Deduplicates immutable artifacts (kernel, runtime, shared libraries/binaries) across
 * compatible distributions while enforcing strict libc/ABI isolation and keeping mutable
 * package databases and guest filesystems completely isolated.
 */

import { AdaptiveCacheManager, sha256Hex } from './AdaptiveCacheManager.ts';
import type { CacheKey } from './AdaptiveCacheManager.ts';

export interface PackageArchiveKey {
  distroId: 'debian' | 'ubuntu' | 'arch' | 'fedora' | 'opensuse' | 'alpine';
  packageName: string;
  version: string;
  architecture: 'wasm32';
  libc: 'glibc' | 'musl';
  abiVersion: string;
  sha256: string;
}

export interface RustArtifactKey {
  artifactName: string;
  kind: 'std-archive' | 'executable' | 'shared-lib' | 'crate-archive';
  rustVersion: string;
  llvmVersion: string;
  targetSpecHash: string;
  libc: 'glibc' | 'musl';
  abiVersion: string;
  coroutinizeRev: string;
  optLevel: string;
  sha256: string;
}

export class SharedArtifactCache {
  private readonly cache: AdaptiveCacheManager;
  private readonly sharedBytesDeduplicated = new Map<string, number>();

  public constructor(cache = AdaptiveCacheManager.getInstance()) {
    this.cache = cache;
  }

  public makeKernelKey(sha256: string, abiVersion = 'wasm32-hwjs-linux-6.12'): CacheKey {
    return {
      namespace: 'shared-kernel',
      artifactHash: sha256.toLowerCase(),
      architecture: 'wasm32',
      abiVersion,
    };
  }

  public makeRuntimeAssetKey(assetName: string, sha256: string, abiVersion = 'wasm32-hwjs-linux-6.12'): CacheKey {
    return {
      namespace: `shared-runtime-${assetName}`,
      artifactHash: sha256.toLowerCase(),
      architecture: 'wasm32',
      abiVersion,
    };
  }

  public makeLibcBinaryKey(
    binaryName: string,
    sha256: string,
    libc: 'glibc' | 'musl',
    abiVersion = 'wasm32-hwjs-linux-6.12'
  ): CacheKey {
    return {
      namespace: `shared-bin-${binaryName}`,
      artifactHash: sha256.toLowerCase(),
      architecture: 'wasm32',
      abiVersion,
      libc,
    };
  }

  public makePackageArchiveKey(pkg: PackageArchiveKey): CacheKey {
    return {
      namespace: `pkg-${pkg.distroId}-${pkg.packageName}-${pkg.version}`,
      artifactHash: pkg.sha256.toLowerCase(),
      architecture: pkg.architecture,
      abiVersion: pkg.abiVersion,
      libc: pkg.libc,
    };
  }

  public makeRustArtifactKey(art: RustArtifactKey): CacheKey {
    return {
      namespace: `rust-${art.kind}-${art.artifactName}-r${art.rustVersion}-llvm${art.llvmVersion}-t${art.targetSpecHash.slice(0, 8)}-c${art.coroutinizeRev.slice(0, 7)}-O${art.optLevel}`,
      artifactHash: art.sha256.toLowerCase(),
      architecture: 'wasm32',
      abiVersion: art.abiVersion,
      libc: art.libc,
    };
  }

  public async getSharedArtifact(key: CacheKey): Promise<Uint8Array | null> {
    const entry = await this.cache.get<Uint8Array>(key);
    if (!entry) return null;
    this.sharedBytesDeduplicated.set(
      entry.compositeKey,
      (this.sharedBytesDeduplicated.get(entry.compositeKey) || 0) + entry.sizeBytes
    );
    return entry.value;
  }

  public async putSharedArtifact(key: CacheKey, bytes: Uint8Array, pinned = false): Promise<boolean> {
    const actual = await sha256Hex(bytes);
    if (actual !== key.artifactHash.toLowerCase()) {
      this.cache.recordCorruption();
      return false;
    }
    return this.cache.put(key, bytes, {
      sizeBytes: bytes.byteLength,
      verified: true,
      pinned,
      weight: pinned ? 3.0 : 1.5,
    });
  }

  public async getVerifiedPackageArchive(pkg: PackageArchiveKey): Promise<Uint8Array | null> {
    const key = this.makePackageArchiveKey(pkg);
    const entry = await this.cache.get<Uint8Array>(key);
    if (!entry) return null;
    const actual = await sha256Hex(entry.value);
    if (actual !== pkg.sha256.toLowerCase()) {
      this.cache.recordCorruption();
      await this.cache.invalidate(key);
      return null;
    }
    return entry.value;
  }

  public async putVerifiedPackageArchive(pkg: PackageArchiveKey, bytes: Uint8Array): Promise<boolean> {
    const actual = await sha256Hex(bytes);
    if (actual !== pkg.sha256.toLowerCase()) {
      this.cache.recordCorruption();
      return false;
    }
    const key = this.makePackageArchiveKey(pkg);
    return this.cache.put(key, bytes, {
      sizeBytes: bytes.byteLength,
      verified: true,
      pinned: false,
      weight: 1.0,
    });
  }

  public getDeduplicationStats(): { uniqueArtifactsReused: number; totalBytesReused: number } {
    let totalBytesReused = 0;
    for (const v of this.sharedBytesDeduplicated.values()) {
      totalBytesReused += v;
    }
    return {
      uniqueArtifactsReused: this.sharedBytesDeduplicated.size,
      totalBytesReused,
    };
  }
}
