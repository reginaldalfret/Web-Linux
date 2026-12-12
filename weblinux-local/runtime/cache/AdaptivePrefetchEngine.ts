/**
 * Phase 34.5 — Adaptive Startup-Aware Prefetch Engine
 * Bounded, cancellable prefetching of boot-critical runtime artifacts without delaying
 * active launches or violating memory pressure limits.
 */

import { AdaptiveCacheManager } from './AdaptiveCacheManager.ts';

export interface PrefetchResult {
  requested: number;
  completed: number;
  skippedDueToPressure: number;
  cancelled: number;
}

export class AdaptivePrefetchEngine {
  private readonly cache: AdaptiveCacheManager;
  private controller: AbortController | null = null;
  private stats: PrefetchResult = {
    requested: 0,
    completed: 0,
    skippedDueToPressure: 0,
    cancelled: 0,
  };

  public constructor(cache = AdaptiveCacheManager.getInstance()) {
    this.cache = cache;
  }

  public cancel(): void {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
  }

  public async prefetchUrls(urls: string[], maxConcurrent = 2): Promise<PrefetchResult> {
    this.cancel();
    const ctrl = new AbortController();
    this.controller = ctrl;

    const bounded = urls.slice(0, 6);
    this.stats.requested += bounded.length;

    const cacheStats = this.cache.getStats();
    if (!cacheStats.enabled || cacheStats.bypassedDueToPressure) {
      this.stats.skippedDueToPressure += bounded.length;
      return { ...this.stats };
    }

    let idx = 0;
    const worker = async () => {
      while (idx < bounded.length) {
        if (ctrl.signal.aborted || this.cache.getStats().bypassedDueToPressure) {
          this.stats.cancelled += 1;
          return;
        }
        const url = bounded[idx++];
        try {
          const res = await fetch(url, { cache: 'force-cache', signal: ctrl.signal });
          if (res.ok) {
            await res.arrayBuffer();
            this.stats.completed += 1;
          }
        } catch {
          if (ctrl.signal.aborted) {
            this.stats.cancelled += 1;
          }
        }
      }
    };

    const workers = Array.from({ length: Math.min(maxConcurrent, bounded.length) }, () => worker());
    await Promise.all(workers);
    if (this.controller === ctrl) {
      this.controller = null;
    }
    return { ...this.stats };
  }

  public getStats(): PrefetchResult {
    return { ...this.stats };
  }
}
