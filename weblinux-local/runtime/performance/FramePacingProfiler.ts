/**
 * Phase 33.1 — Standardized Frame Pacing Profiler
 * Separates startup, active workload, and idle rendering phases and records
 * guest production, compositor submissions, presented intervals, skipped frames,
 * main-thread long tasks, and software fallback state.
 */

export type FramePacingPhase = 'startup' | 'active' | 'idle';

export interface FramePacingSummary {
  phase: FramePacingPhase;
  durationMs: number;
  presentedSamples: number;
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  meanMs: number;
  stddevMs: number;
  effectivePresentedFps: number;
  droppedOver25ms: number;
  guestFramesDelta: number;
  rendersDelta: number;
  skippedFramesDelta: number;
  uploadsDelta: number;
  gpuExecMsDelta: number;
  longTaskCount: number;
  longTaskMaxMs: number;
  displayBackend: string | null;
  execKind: string | null;
  softwareFallback: boolean;
}

export function computeFrameStats(intervalsMs: number[]): {
  p50Ms: number;
  p90Ms: number;
  p95Ms: number;
  meanMs: number;
  stddevMs: number;
  effectivePresentedFps: number;
  droppedOver25ms: number;
} {
  const sorted = intervalsMs.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!sorted.length) {
    return { p50Ms: 0, p90Ms: 0, p95Ms: 0, meanMs: 0, stddevMs: 0, effectivePresentedFps: 0, droppedOver25ms: 0 };
  }
  const pct = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
  const mean = sorted.reduce((a, b) => a + b, 0) / sorted.length;
  const variance = sorted.reduce((a, b) => a + (b - mean) ** 2, 0) / sorted.length;
  return {
    p50Ms: Number(pct(0.5).toFixed(2)),
    p90Ms: Number(pct(0.9).toFixed(2)),
    p95Ms: Number(pct(0.95).toFixed(2)),
    meanMs: Number(mean.toFixed(2)),
    stddevMs: Number(Math.sqrt(variance).toFixed(2)),
    effectivePresentedFps: mean > 0 ? Number((1000 / mean).toFixed(2)) : 0,
    droppedOver25ms: sorted.filter((d) => d > 25).length,
  };
}

export class FramePacingProfiler {
  public async measureWindow(phase: FramePacingPhase, durationMs = 4000): Promise<FramePacingSummary> {
    const g = (typeof globalThis !== 'undefined' ? globalThis : {}) as any;
    const rv = g.rvDisplay || null;
    const gpu = g.rvGpu?.stats || null;
    const startFrames = Number(rv?.stats?.frames || 0);
    const startRenders = Number(rv?.stats?.renders || 0);
    const startSkipped = Number(rv?.stats?.skippedFrames || 0);
    const startUploads = Number(rv?.stats?.uploads || 0);
    const startExecMs = Number(gpu?.exec?.execMs || 0);

    const longTasks: number[] = [];
    let observer: PerformanceObserver | null = null;
    if (typeof PerformanceObserver === 'function') {
      try {
        observer = new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            longTasks.push(entry.duration);
          }
        });
        observer.observe({ entryTypes: ['longtask'] });
      } catch {
        observer = null;
      }
    }

    const deltas = await new Promise<number[]>((resolve) => {
      const out: number[] = [];
      let prev = performance.now();
      const end = prev + durationMs;
      const tick = (now: number) => {
        out.push(now - prev);
        prev = now;
        if (now < end) requestAnimationFrame(tick);
        else resolve(out.slice(1));
      };
      requestAnimationFrame(tick);
    });

    if (observer) observer.disconnect();
    const stats = computeFrameStats(deltas);
    const endFrames = Number(rv?.stats?.frames || 0);
    const endRenders = Number(rv?.stats?.renders || 0);
    const endSkipped = Number(rv?.stats?.skippedFrames || 0);
    const endUploads = Number(rv?.stats?.uploads || 0);
    const endExecMs = Number((g.rvGpu?.stats?.exec?.execMs) || 0);
    const displayBackend = rv?.backend ? rv.backend() : null;
    const execKind = g.rvGpu?.stats?.exec_kind || null;

    return {
      phase,
      durationMs,
      presentedSamples: deltas.length,
      ...stats,
      guestFramesDelta: endFrames - startFrames,
      rendersDelta: endRenders - startRenders,
      skippedFramesDelta: endSkipped - startSkipped,
      uploadsDelta: endUploads - startUploads,
      gpuExecMsDelta: Number((endExecMs - startExecMs).toFixed(2)),
      longTaskCount: longTasks.length,
      longTaskMaxMs: longTasks.length ? Number(Math.max(...longTasks).toFixed(2)) : 0,
      displayBackend,
      execKind,
      softwareFallback: displayBackend === 'software' || execKind === 'software',
    };
  }
}
