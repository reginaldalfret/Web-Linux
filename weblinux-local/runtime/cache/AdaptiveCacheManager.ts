/**
 * Phase 34.5 — Adaptive Multi-Level Cache Engine
 * Coordinates L1 Adaptive RAM Cache (weighted LRU, pinning, refcounting, memory pressure),
 * L0 Compiled WebAssembly.Module reuse, L2 OPFS persistent cache, and request coalescing.
 */

export type CacheProfileId =
  | 'disabled'
  | 'low'
  | 'conservative'
  | 'balanced'
  | 'performance'
  | 'high-memory';

export const CACHE_PROFILE_BUDGETS_MB: Record<CacheProfileId, number> = {
  disabled: 0,
  low: 64,
  conservative: 128,
  balanced: 256,
  performance: 512,
  'high-memory': 1024,
};

export interface CacheKey {
  namespace: string;
  artifactHash: string;
  architecture: string;
  abiVersion: string;
  libc?: string;
}

export interface CacheEntry<T = unknown> {
  key: CacheKey;
  compositeKey: string;
  value: T;
  sizeBytes: number;
  lastAccessed: number;
  createdAt: number;
  verified: boolean;
  pinned: boolean;
  referenceCount: number;
  source: 'ram' | 'opfs';
  weight: number;
}

export interface CacheStats {
  profile: CacheProfileId;
  enabled: boolean;
  ramUsedBytes: number;
  ramBudgetBytes: number;
  ramSoftLimitBytes: number;
  opfsUsedBytes: number;
  entryCount: number;
  wasmModuleCount: number;
  cacheHits: number;
  cacheMisses: number;
  hitRate: number;
  evictions: number;
  invalidations: number;
  corruptionEvents: number;
  coalescedRequests: number;
  memoryPressureEvents: number;
  bypassedDueToPressure: boolean;
}

export interface OpfsCacheBackend {
  isSupported(): boolean;
  getBytes(compositeKey: string, expectedSha256?: string): Promise<Uint8Array | null>;
  putBytes(compositeKey: string, sha256: string, bytes: Uint8Array, meta?: Record<string, unknown>): Promise<boolean>;
  deleteEntry(compositeKey: string): Promise<void>;
  clearDisposableCache(): Promise<number>;
  getUsageBytes(): Promise<number>;
}

export function buildCompositeCacheKey(key: CacheKey): string {
  const libcPart = key.libc ? `:${key.libc}` : '';
  return `${key.namespace}:${key.architecture}:${key.abiVersion}${libcPart}:${key.artifactHash.toLowerCase()}`;
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function selectAdaptiveBudgetMB(): { profile: CacheProfileId; budgetMB: number; hintDeviceMemoryGB: number | null } {
  const devMem =
    typeof navigator !== 'undefined' && typeof (navigator as any).deviceMemory === 'number'
      ? ((navigator as any).deviceMemory as number)
      : null;

  if (devMem !== null) {
    if (devMem <= 2) return { profile: 'low', budgetMB: 64, hintDeviceMemoryGB: devMem };
    if (devMem <= 4) return { profile: 'conservative', budgetMB: 128, hintDeviceMemoryGB: devMem };
    if (devMem >= 8) return { profile: 'balanced', budgetMB: 256, hintDeviceMemoryGB: devMem };
  }
  return { profile: 'conservative', budgetMB: 128, hintDeviceMemoryGB: devMem };
}

export class AdaptiveCacheManager {
  private static instance: AdaptiveCacheManager | null = null;

  private entries = new Map<string, CacheEntry>();
  private wasmModules = new Map<string, { module: WebAssembly.Module; exports: string[]; imports: Array<{ module: string; name: string; kind: string }>; sha256: string; compileMs: number }>();
  private inflight = new Map<string, Promise<unknown>>();
  private opfsBackend: OpfsCacheBackend | null = null;

  private profile: CacheProfileId = 'conservative';
  private ramEnabled = true;
  private opfsEnabled = true;
  private ramBudgetBytes = CACHE_PROFILE_BUDGETS_MB.conservative * 1024 * 1024;
  private ramUsedBytes = 0;
  private opfsUsedBytes = 0;

  private cacheHits = 0;
  private cacheMisses = 0;
  private evictions = 0;
  private invalidations = 0;
  private corruptionEvents = 0;
  private coalescedRequests = 0;
  private memoryPressureEvents = 0;
  private bypassedDueToPressure = false;

  public static getInstance(): AdaptiveCacheManager {
    if (!AdaptiveCacheManager.instance) {
      AdaptiveCacheManager.instance = new AdaptiveCacheManager();
    }
    return AdaptiveCacheManager.instance;
  }

  public constructor(budgetMB = 128) {
    this.setBudgetMB(budgetMB);
  }

  public attachOpfsBackend(backend: OpfsCacheBackend | null): void {
    this.opfsBackend = backend;
  }

  public configure(opts: {
    profile?: CacheProfileId;
    ramBudgetMB?: number;
    ramEnabled?: boolean;
    opfsEnabled?: boolean;
  }): void {
    if (opts.profile) {
      this.profile = opts.profile;
      this.ramBudgetBytes = CACHE_PROFILE_BUDGETS_MB[opts.profile] * 1024 * 1024;
      this.ramEnabled = opts.profile !== 'disabled';
    }
    if (typeof opts.ramBudgetMB === 'number') {
      this.setBudgetMB(opts.ramBudgetMB);
    }
    if (typeof opts.ramEnabled === 'boolean') {
      this.ramEnabled = opts.ramEnabled;
    }
    if (typeof opts.opfsEnabled === 'boolean') {
      this.opfsEnabled = opts.opfsEnabled;
    }
    if (!this.ramEnabled || this.ramBudgetBytes === 0) {
      this.evictToBudget(0);
    } else {
      this.evictToBudget(this.ramBudgetBytes);
    }
  }

  public setBudgetMB(budgetMB: number): void {
    const clamped = Math.max(0, Math.min(1024, Math.floor(budgetMB)));
    this.ramBudgetBytes = clamped * 1024 * 1024;
    this.ramEnabled = clamped > 0;
    const matched = (Object.entries(CACHE_PROFILE_BUDGETS_MB) as Array<[CacheProfileId, number]>).find(
      ([, mb]) => mb === clamped
    );
    if (matched) this.profile = matched[0];
    this.evictToBudget(this.ramBudgetBytes);
  }

  public has(key: CacheKey): boolean {
    const ck = buildCompositeCacheKey(key);
    return this.entries.has(ck);
  }

  public async get<T = Uint8Array>(key: CacheKey): Promise<CacheEntry<T> | null> {
    const ck = buildCompositeCacheKey(key);
    if (this.ramEnabled && !this.bypassedDueToPressure) {
      const entry = this.entries.get(ck);
      if (entry) {
        entry.lastAccessed = Date.now();
        this.cacheHits += 1;
        return entry as CacheEntry<T>;
      }
    }

    if (this.opfsEnabled && this.opfsBackend?.isSupported()) {
      const bytes = await this.opfsBackend.getBytes(ck, key.artifactHash);
      if (bytes) {
        this.cacheHits += 1;
        if (this.ramEnabled && !this.bypassedDueToPressure && bytes.byteLength <= this.ramBudgetBytes) {
          await this.put(key, bytes as unknown as T, {
            sizeBytes: bytes.byteLength,
            verified: true,
            source: 'opfs',
            skipOpfsWrite: true,
          });
        }
        const now = Date.now();
        return {
          key,
          compositeKey: ck,
          value: bytes as unknown as T,
          sizeBytes: bytes.byteLength,
          lastAccessed: now,
          createdAt: now,
          verified: true,
          pinned: false,
          referenceCount: 0,
          source: 'opfs',
          weight: 1,
        };
      }
    }

    this.cacheMisses += 1;
    return null;
  }

  public async put<T>(
    key: CacheKey,
    value: T,
    opts?: {
      sizeBytes?: number;
      verified?: boolean;
      pinned?: boolean;
      weight?: number;
      source?: 'ram' | 'opfs';
      skipOpfsWrite?: boolean;
    }
  ): Promise<boolean> {
    const ck = buildCompositeCacheKey(key);
    const sizeBytes = Math.max(0, opts?.sizeBytes ?? (value instanceof Uint8Array ? value.byteLength : 0));
    const verified = opts?.verified ?? true;
    const pinned = opts?.pinned ?? false;
    const weight = Math.max(0.1, opts?.weight ?? 1);

    if (!verified) {
      return false;
    }

    if (this.opfsEnabled && !opts?.skipOpfsWrite && this.opfsBackend?.isSupported() && value instanceof Uint8Array) {
      await this.opfsBackend.putBytes(ck, key.artifactHash, value, {
        namespace: key.namespace,
        architecture: key.architecture,
        abiVersion: key.abiVersion,
        libc: key.libc,
      });
      this.opfsUsedBytes = await this.opfsBackend.getUsageBytes();
    }

    if (!this.ramEnabled || this.bypassedDueToPressure || this.ramBudgetBytes === 0) {
      return false;
    }

    // Admission control: reject single unpinned object larger than hard budget
    if (!pinned && sizeBytes > this.ramBudgetBytes) {
      return false;
    }

    const existing = this.entries.get(ck);
    if (existing) {
      this.ramUsedBytes = Math.max(0, this.ramUsedBytes - existing.sizeBytes);
      this.entries.delete(ck);
    }

    const softLimit = Math.floor(this.ramBudgetBytes * 0.8);
    if (this.ramUsedBytes + sizeBytes > softLimit) {
      this.evictToBudget(Math.max(0, this.ramBudgetBytes - sizeBytes));
    }

    if (!pinned && this.ramUsedBytes + sizeBytes > this.ramBudgetBytes) {
      return false;
    }

    const now = Date.now();
    const entry: CacheEntry<T> = {
      key,
      compositeKey: ck,
      value,
      sizeBytes,
      lastAccessed: now,
      createdAt: now,
      verified,
      pinned,
      referenceCount: 0,
      source: opts?.source ?? 'ram',
      weight,
    };
    this.entries.set(ck, entry);
    this.ramUsedBytes += sizeBytes;
    return true;
  }

  public pin(key: CacheKey): boolean {
    const entry = this.entries.get(buildCompositeCacheKey(key));
    if (!entry) return false;
    entry.pinned = true;
    entry.lastAccessed = Date.now();
    return true;
  }

  public unpin(key: CacheKey): boolean {
    const entry = this.entries.get(buildCompositeCacheKey(key));
    if (!entry) return false;
    entry.pinned = false;
    return true;
  }

  public retain(key: CacheKey): boolean {
    const entry = this.entries.get(buildCompositeCacheKey(key));
    if (!entry) return false;
    entry.referenceCount += 1;
    entry.lastAccessed = Date.now();
    return true;
  }

  public release(key: CacheKey): boolean {
    const entry = this.entries.get(buildCompositeCacheKey(key));
    if (!entry) return false;
    entry.referenceCount = Math.max(0, entry.referenceCount - 1);
    return true;
  }

  public async invalidate(key: CacheKey): Promise<boolean> {
    const ck = buildCompositeCacheKey(key);
    let removed = false;
    const entry = this.entries.get(ck);
    if (entry) {
      this.ramUsedBytes = Math.max(0, this.ramUsedBytes - entry.sizeBytes);
      this.entries.delete(ck);
      removed = true;
    }
    if (this.wasmModules.delete(ck)) {
      removed = true;
    }
    if (this.opfsBackend?.isSupported()) {
      await this.opfsBackend.deleteEntry(ck);
      this.opfsUsedBytes = await this.opfsBackend.getUsageBytes();
    }
    if (removed) this.invalidations += 1;
    return removed;
  }

  public evict(targetBytesToFree = 0): number {
    const targetBudget = Math.max(0, this.ramUsedBytes - targetBytesToFree);
    return this.evictToBudget(targetBudget);
  }

  private evictToBudget(targetBytes: number): number {
    if (this.ramUsedBytes <= targetBytes) return 0;
    const candidates = Array.from(this.entries.values())
      .filter((e) => !e.pinned && e.referenceCount === 0)
      .sort((a, b) => {
        // Weighted LRU: lower (lastAccessed / weight) evicted first, tie-break oldest
        const scoreA = a.lastAccessed - a.weight * 1000;
        const scoreB = b.lastAccessed - b.weight * 1000;
        return scoreA - scoreB;
      });

    let freedCount = 0;
    for (const c of candidates) {
      if (this.ramUsedBytes <= targetBytes) break;
      this.entries.delete(c.compositeKey);
      this.ramUsedBytes = Math.max(0, this.ramUsedBytes - c.sizeBytes);
      this.evictions += 1;
      freedCount += 1;
    }
    return freedCount;
  }

  public handleMemoryPressure(critical = false): number {
    this.memoryPressureEvents += 1;
    this.bypassedDueToPressure = critical;
    const target = critical ? 0 : Math.floor(this.ramBudgetBytes * 0.5);
    return this.evictToBudget(target);
  }

  public recoverFromMemoryPressure(): void {
    this.bypassedDueToPressure = false;
  }

  public recordCorruption(): void {
    this.corruptionEvents += 1;
  }

  public async verifyIntegrity(key: CacheKey): Promise<boolean> {
    const ck = buildCompositeCacheKey(key);
    const entry = this.entries.get(ck);
    if (!entry || !(entry.value instanceof Uint8Array)) return false;
    const actual = await sha256Hex(entry.value);
    if (actual !== key.artifactHash.toLowerCase()) {
      this.corruptionEvents += 1;
      await this.invalidate(key);
      return false;
    }
    return true;
  }

  public getWasmModule(key: CacheKey): {
    module: WebAssembly.Module;
    exports: string[];
    imports: Array<{ module: string; name: string; kind: string }>;
    sha256: string;
    compileMs: number;
  } | null {
    if (!this.ramEnabled || this.bypassedDueToPressure) return null;
    const ck = buildCompositeCacheKey(key);
    const mod = this.wasmModules.get(ck);
    if (mod) {
      this.cacheHits += 1;
      return mod;
    }
    return null;
  }

  public putWasmModule(
    key: CacheKey,
    data: {
      module: WebAssembly.Module;
      exports: string[];
      imports: Array<{ module: string; name: string; kind: string }>;
      sha256: string;
      compileMs: number;
    }
  ): void {
    if (!this.ramEnabled || this.bypassedDueToPressure) return;
    const ck = buildCompositeCacheKey(key);
    this.wasmModules.set(ck, data);
  }

  public async coalesce<T>(coalesceKey: string, factory: () => Promise<T>): Promise<T> {
    const existing = this.inflight.get(coalesceKey);
    if (existing) {
      this.coalescedRequests += 1;
      return existing as Promise<T>;
    }
    const p = factory().finally(() => {
      this.inflight.delete(coalesceKey);
    });
    this.inflight.set(coalesceKey, p);
    return p;
  }

  public async clearCache(opts?: { includeOpfs?: boolean; forcePinned?: boolean }): Promise<void> {
    if (opts?.forcePinned) {
      this.entries.clear();
      this.ramUsedBytes = 0;
      this.wasmModules.clear();
    } else {
      for (const [k, e] of this.entries.entries()) {
        if (!e.pinned && e.referenceCount === 0) {
          this.entries.delete(k);
          this.ramUsedBytes = Math.max(0, this.ramUsedBytes - e.sizeBytes);
        }
      }
      this.wasmModules.clear();
    }
    if (opts?.includeOpfs !== false && this.opfsBackend?.isSupported()) {
      await this.opfsBackend.clearDisposableCache();
      this.opfsUsedBytes = await this.opfsBackend.getUsageBytes();
    }
  }

  public getStats(): CacheStats {
    const total = this.cacheHits + this.cacheMisses;
    return {
      profile: this.profile,
      enabled: this.ramEnabled || this.opfsEnabled,
      ramUsedBytes: this.ramUsedBytes,
      ramBudgetBytes: this.ramBudgetBytes,
      ramSoftLimitBytes: Math.floor(this.ramBudgetBytes * 0.8),
      opfsUsedBytes: this.opfsUsedBytes,
      entryCount: this.entries.size,
      wasmModuleCount: this.wasmModules.size,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      hitRate: total > 0 ? Number(((this.cacheHits / total) * 100).toFixed(2)) : 0,
      evictions: this.evictions,
      invalidations: this.invalidations,
      corruptionEvents: this.corruptionEvents,
      coalescedRequests: this.coalescedRequests,
      memoryPressureEvents: this.memoryPressureEvents,
      bypassedDueToPressure: this.bypassedDueToPressure,
    };
  }
}
