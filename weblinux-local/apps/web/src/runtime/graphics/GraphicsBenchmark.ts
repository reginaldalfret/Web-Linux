/**
 * Stage 7 — WebGPU vs WebGL2 Identical Workload Benchmark
 *
 * Benchmarks initialization time, texture uploads, 6-window composition,
 * window movement, scrolling, sustained rendering, idle rendering,
 * GPU timestamp queries (when supported), and compute shader swizzle.
 */

import { detectGraphicsCapabilities, type DisplayBackend, type DisplayTextureHandle } from './GraphicsCapabilities';
import { WebGPUBackend } from './WebGPUBackend';
import { WebGL2Backend } from './WebGL2Backend';

export interface ResolutionBenchmarkResult {
  resolution: string;
  width: number;
  height: number;
  initTimeMs: number;
  uploadAvgMs: number;
  uploadP95Ms: number;
  composeAvgMs: number;
  composeP50Ms: number;
  composeP95Ms: number;
  droppedFramesOver16_7ms: number;
  idleFrameMs: number;
  gpuPassTimeMs: number | null;
  usedJSHeapMB: number | null;
  deviceLostCount: number;
}

export interface ComputeBenchmarkResult {
  resolution: string;
  cpuUploadMs: number;
  gpuComputeMs: number;
  totalMs: number;
}

export interface BackendComparisonReport {
  timestamp: string;
  capabilities: Awaited<ReturnType<typeof detectGraphicsCapabilities>>;
  webgpu: {
    available: boolean;
    error: string | null;
    resolutions: ResolutionBenchmarkResult[];
    compute: ComputeBenchmarkResult[];
  };
  webgl2: {
    available: boolean;
    error: string | null;
    resolutions: ResolutionBenchmarkResult[];
  };
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  return Number(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))].toFixed(3));
}

async function benchmarkBackendAtResolution(
  makeBackend: () => DisplayBackend,
  width: number,
  height: number,
  frames = 60
): Promise<ResolutionBenchmarkResult> {
  const host = document.createElement('div');
  host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;';
  document.body.appendChild(host);

  const backend = makeBackend();
  const tInit0 = performance.now();
  const ok = await backend.init(host);
  const initTimeMs = Number((performance.now() - tInit0).toFixed(2));
  if (!ok) {
    host.remove();
    throw new Error(`${backend.kind} init failed`);
  }

  backend.resize(width, height, 1, width, height);

  // Create 6 simulated desktop window textures (512x384 each, ~786 KiB)
  const winW = 512;
  const winH = 384;
  const stride = winW * 4;
  const buf = new ArrayBuffer(stride * winH);
  const view = new Uint8Array(buf);
  for (let i = 0; i < view.length; i += 4) {
    view[i] = (i >> 2) & 0xff;
    view[i + 1] = (i >> 4) & 0xff;
    view[i + 2] = 0xc0;
    view[i + 3] = 0xff;
  }

  const textures: DisplayTextureHandle[] = [];
  for (let i = 0; i < 6; i++) {
    const tex = backend.createTexture(winW, winH);
    backend.uploadRect(tex, buf, 0, stride, 0, 0, winW, winH, view);
    textures.push(tex);
  }

  const uploadTimes: number[] = [];
  const composeTimes: number[] = [];

  for (let f = 0; f < frames; f++) {
    // 1. Damage upload on 2 active windows (moving/scrolling)
    const tu0 = performance.now();
    backend.uploadRect(textures[0], buf, 0, stride, 0, (f * 8) % 128, winW, 128, view);
    backend.uploadRect(textures[1], buf, 0, stride, 0, (f * 4) % 128, winW, 64, view);
    uploadTimes.push(performance.now() - tu0);

    // 2. Full 6-window scene composition with movement & alpha/fade
    const tc0 = performance.now();
    backend.beginScene(true, width, height);
    for (let w = 0; w < 6; w++) {
      const wx = 40 + w * 110 + ((f * 3) % 120);
      const wy = 40 + w * 55 + ((f * 2) % 80);
      backend.drawQuad(textures[w], wx, wy, winW, winH, w % 2 === 0, false, w < 4, w === 5 ? 0.85 : 1.0);
    }
    backend.endScene();
    composeTimes.push(performance.now() - tc0);

    await new Promise((r) => requestAnimationFrame(() => r(undefined)));
  }

  // Idle frame timing (no uploads, clean scene check)
  const ti0 = performance.now();
  backend.beginScene(false, width, height);
  backend.endScene();
  const idleFrameMs = Number((performance.now() - ti0).toFixed(3));

  const gpuPassTimeMs = backend instanceof WebGPUBackend ? backend.getLastGpuPassMs() : null;
  const mem = (performance as any).memory;
  const usedJSHeapMB = mem ? Number((mem.usedJSHeapSize / (1024 * 1024)).toFixed(2)) : null;
  const deviceLostCount = backend.getDeviceLostCount();

  for (const t of textures) backend.deleteTexture(t);
  backend.destroy();
  host.remove();

  const sortedU = uploadTimes.slice().sort((a, b) => a - b);
  const sortedC = composeTimes.slice().sort((a, b) => a - b);
  const avg = (a: number[]) => Number((a.reduce((x, y) => x + y, 0) / a.length).toFixed(3));

  return {
    resolution: `${width}x${height}`,
    width,
    height,
    initTimeMs,
    uploadAvgMs: avg(sortedU),
    uploadP95Ms: percentile(sortedU, 0.95),
    composeAvgMs: avg(sortedC),
    composeP50Ms: percentile(sortedC, 0.5),
    composeP95Ms: percentile(sortedC, 0.95),
    droppedFramesOver16_7ms: composeTimes.filter((t) => t > 16.7).length,
    idleFrameMs,
    gpuPassTimeMs,
    usedJSHeapMB,
    deviceLostCount,
  };
}

export async function runGraphicsBackendComparison(): Promise<BackendComparisonReport> {
  const capabilities = await detectGraphicsCapabilities();
  const resolutions: Array<[number, number]> = [
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ];

  const report: BackendComparisonReport = {
    timestamp: new Date().toISOString(),
    capabilities,
    webgpu: { available: false, error: null, resolutions: [], compute: [] },
    webgl2: { available: false, error: null, resolutions: [] },
  };

  if (capabilities.webgpu.deviceCreated && !capabilities.webgpu.isFallbackAdapter) {
    report.webgpu.available = true;
    try {
      for (const [w, h] of resolutions) {
        report.webgpu.resolutions.push(
          await benchmarkBackendAtResolution(() => new WebGPUBackend(), w, h, 45)
        );
      }
      // Compute experiment at 1920x1080 and 2560x1440
      const host = document.createElement('div');
      document.body.appendChild(host);
      const compBackend = new WebGPUBackend();
      if (await compBackend.init(host)) {
        for (const [w, h] of [
          [1920, 1080],
          [2560, 1440],
        ]) {
          const c = await compBackend.runComputeSwizzleBenchmark(w, h);
          report.webgpu.compute.push({ resolution: `${w}x${h}`, ...c });
        }
      }
      compBackend.destroy();
      host.remove();
    } catch (err: any) {
      report.webgpu.error = err?.message || String(err);
    }
  } else {
    report.webgpu.error = capabilities.webgpu.error || 'WebGPU unavailable or fallback adapter';
  }

  if (capabilities.webgl2.available) {
    report.webgl2.available = true;
    try {
      for (const [w, h] of resolutions) {
        report.webgl2.resolutions.push(
          await benchmarkBackendAtResolution(() => new WebGL2Backend(), w, h, 45)
        );
      }
    } catch (err: any) {
      report.webgl2.error = err?.message || String(err);
    }
  } else {
    report.webgl2.error = 'WebGL2 unavailable';
  }

  return report;
}
