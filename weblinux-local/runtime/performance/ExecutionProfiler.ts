/**
 * Phase 32 — Unified Execution Profiler
 * Aggregates existing runtime, JIT, jitcache, syscall/worker, storage, display, and GPU telemetry
 * with minimal overhead (sampling/on-demand snapshots, zero hot-loop allocations).
 */

export interface TranslationAndJitTelemetry {
  programHits: number;
  programCompiles: number;
  blockHits: number;
  blockCompiles: number;
  hitUs: number;
  compileUs: number;
  bytesHit: number;
  bytesCompiled: number;
  evicted: number;
  keptKiB: number;
  cacheHitRatePct: number;
  jitCacheBytesRestored: number;
  jitCacheBytesStored: number;
  jitCacheLoadMs: number;
  jitCacheRejected: number;
  jitCacheCompacted: number;
}

export interface StartupMilestonesTelemetry {
  pageLoadMs: number | null;
  kernelDownloadMs: number | null;
  kernelCompileMs: number | null;
  jitCacheOpenMs: number | null;
  bootCallMs: number | null;
  shellReadyMs: number | null;
  waylandActiveMs: number | null;
  firstFrameMs: number | null;
  desktopReadyMs: number | null;
}

export interface StorageTelemetry {
  writesReceived: number;
  writesCompleted: number;
  flushesCompleted: number;
  flushErrors: number;
  generation: number;
}

export interface GpuAndDisplayTelemetry {
  displayBackend: string | null;
  execKind: string | null;
  frames: number;
  renders: number;
  skippedFrames: number;
  uploads: number;
  uploadBytes: number;
  fps: number;
  gpuPresents: number;
  gpuExecMs: number;
  gpuRecords: number;
  gpuSubmits: number;
}

export interface ExecutionRouterTelemetry {
  directWasmRuns: number;
  aotWasmRuns: number;
  riscvJitRuns: number;
  fallbacks: number;
  lastTarget: string | null;
  lastFallbackReason: string | null;
}

export interface ExecutionProfileSnapshot {
  timestamp: string;
  uptimeMs: number;
  config: {
    samplingEnabled: boolean;
    sampleIntervalMs: number;
  };
  startup: StartupMilestonesTelemetry;
  jit: TranslationAndJitTelemetry;
  workers: {
    workerCount: number;
    contextSwitches: number;
    dlLoadedCount: number;
  };
  storage: StorageTelemetry;
  gpu: GpuAndDisplayTelemetry;
  router: ExecutionRouterTelemetry;
  memory: {
    usedJSHeapMB: number | null;
    totalJSHeapMB: number | null;
    guestMemoryMB: number;
  };
}

export class ExecutionProfiler {
  private readonly startTimeMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
  private samplingEnabled = true;
  private sampleIntervalMs = 1000;
  private sampleTimer: ReturnType<typeof setInterval> | null = null;
  private readonly samples: ExecutionProfileSnapshot[] = [];
  private readonly maxSamples = 120;

  public startup: StartupMilestonesTelemetry = {
    pageLoadMs: null,
    kernelDownloadMs: null,
    kernelCompileMs: null,
    jitCacheOpenMs: null,
    bootCallMs: null,
    shellReadyMs: null,
    waylandActiveMs: null,
    firstFrameMs: null,
    desktopReadyMs: null,
  };

  public router: ExecutionRouterTelemetry = {
    directWasmRuns: 0,
    aotWasmRuns: 0,
    riscvJitRuns: 0,
    fallbacks: 0,
    lastTarget: null,
    lastFallbackReason: null,
  };

  private guestMemoryMB = 0;
  private workerCount = 0;

  public configure(opts: { samplingEnabled?: boolean; sampleIntervalMs?: number; guestMemoryMB?: number; workerCount?: number }): void {
    if (typeof opts.samplingEnabled === 'boolean') this.samplingEnabled = opts.samplingEnabled;
    if (typeof opts.sampleIntervalMs === 'number' && opts.sampleIntervalMs >= 100) this.sampleIntervalMs = opts.sampleIntervalMs;
    if (typeof opts.guestMemoryMB === 'number') this.guestMemoryMB = opts.guestMemoryMB;
    if (typeof opts.workerCount === 'number') this.workerCount = opts.workerCount;
  }

  public markStartup<K extends keyof StartupMilestonesTelemetry>(key: K, valueMs: number): void {
    this.startup[key] = Math.round(valueMs);
  }

  public recordRouterExecution(target: 'direct-wasm' | 'aot-wasm' | 'riscv-jit' | 'wasm32-hwjs', fallbackReason?: string | null): void {
    if (target === 'direct-wasm' || target === 'wasm32-hwjs') this.router.directWasmRuns++;
    else if (target === 'aot-wasm') this.router.aotWasmRuns++;
    else this.router.riscvJitRuns++;
    if (fallbackReason) {
      this.router.fallbacks++;
      this.router.lastFallbackReason = fallbackReason;
    }
    this.router.lastTarget = target;
  }

  public startSampling(): void {
    if (!this.samplingEnabled || this.sampleTimer !== null || typeof setInterval !== 'function') return;
    this.sampleTimer = setInterval(() => {
      const snap = this.snapshot();
      this.samples.push(snap);
      if (this.samples.length > this.maxSamples) {
        this.samples.shift();
      }
    }, this.sampleIntervalMs);
  }

  public stopSampling(): void {
    if (this.sampleTimer !== null) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }
  }

  public getSamples(): ExecutionProfileSnapshot[] {
    return this.samples.slice();
  }

  public snapshot(): ExecutionProfileSnapshot {
    const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as any;
    const os = g.linuxOs || null;
    const jitRaw = os?.jit?.stats ? os.jit.stats() : {};
    const jitCacheStats = g.weblinuxJitCacheStats || os?.jitcache?.stats || {};
    const dlRaw = os?.dl?.stats ? os.dl.stats() : {};
    const rvDisplay = g.rvDisplay || null;
    const rvStats = rvDisplay?.stats || {};
    const rvGpuStats = g.rvGpu?.stats || {};
    const diskStats = g.weblinuxDiskMetrics || {};
    const perfMem = typeof performance !== 'undefined' ? (performance as any).memory : null;

    const hits = Number(jitRaw.hits || 0);
    const compiles = Number(jitRaw.compiles || 0);
    const totalLookups = hits + compiles;

    return {
      timestamp: new Date().toISOString(),
      uptimeMs: Math.round((typeof performance !== 'undefined' ? performance.now() : Date.now()) - this.startTimeMs),
      config: {
        samplingEnabled: this.samplingEnabled,
        sampleIntervalMs: this.sampleIntervalMs,
      },
      startup: { ...this.startup },
      jit: {
        programHits: Number(jitRaw.program_hits || 0),
        programCompiles: Number(jitRaw.program_compiles || 0),
        blockHits: hits,
        blockCompiles: compiles,
        hitUs: Number(jitRaw.hit_us || 0),
        compileUs: Number(jitRaw.compile_us || 0),
        bytesHit: Number(jitRaw.bytes_hit || 0),
        bytesCompiled: Number(jitRaw.bytes_compiled || 0),
        evicted: Number(jitRaw.evicted || 0),
        keptKiB: Number(jitRaw.kept_kib || 0),
        cacheHitRatePct: totalLookups > 0 ? Number(((hits / totalLookups) * 100).toFixed(2)) : 0,
        jitCacheBytesRestored: Number(jitCacheStats.bytesRestored || 0),
        jitCacheBytesStored: Number(jitCacheStats.bytesStored || 0),
        jitCacheLoadMs: Number(jitCacheStats.loadMs || 0),
        jitCacheRejected: Number(jitCacheStats.rejected || 0),
        jitCacheCompacted: Number(jitCacheStats.compacted || 0),
      },
      workers: {
        workerCount: this.workerCount,
        contextSwitches: Number(os?.switches_all?.() || 0),
        dlLoadedCount: Object.keys(dlRaw).length,
      },
      storage: {
        writesReceived: Number(diskStats.writesReceived || 0),
        writesCompleted: Number(diskStats.writesCompleted || 0),
        flushesCompleted: Number(diskStats.flushesCompleted || 0),
        flushErrors: Number(diskStats.flushErrors || 0),
        generation: Number(diskStats.generation || 0),
      },
      gpu: {
        displayBackend: rvDisplay?.backend ? rvDisplay.backend() : null,
        execKind: rvGpuStats.exec_kind || null,
        frames: Number(rvStats.frames || 0),
        renders: Number(rvStats.renders || 0),
        skippedFrames: Number(rvStats.skippedFrames || 0),
        uploads: Number(rvStats.uploads || 0),
        uploadBytes: Number(rvStats.uploadBytes || 0),
        fps: Number(rvStats.fps || 0),
        gpuPresents: Number(rvGpuStats.presents || 0),
        gpuExecMs: Number(rvGpuStats.exec?.execMs || 0),
        gpuRecords: Number(rvGpuStats.exec?.records || 0),
        gpuSubmits: Number(rvGpuStats.exec?.submits || 0),
      },
      router: { ...this.router },
      memory: {
        usedJSHeapMB: perfMem ? Number((perfMem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
        totalJSHeapMB: perfMem ? Number((perfMem.totalJSHeapSize / (1024 * 1024)).toFixed(2)) : null,
        guestMemoryMB: this.guestMemoryMB,
      },
    };
  }
}

export const sharedExecutionProfiler = new ExecutionProfiler();
if (typeof globalThis !== 'undefined') {
  (globalThis as any).weblinuxProfiler = sharedExecutionProfiler;
}
