/**
 * Stage 2 — WebGPU & WebGL2 Capability Detection
 *
 * Probes secure context, navigator.gpu, GPUAdapter, GPUDevice, features,
 * limits, preferred canvas format, timestamp-query support, and device loss
 * without assuming WebGPU is usable merely because navigator.gpu exists.
 */

export type GraphicsBackendKind = 'auto' | 'webgpu' | 'webgl2' | 'software';
export type ResolvedBackendKind = 'webgpu' | 'webgl2' | 'software';

export interface WebGPUCapabilityInfo {
  secureContext: boolean;
  navigatorGpuPresent: boolean;
  adapterAvailable: boolean;
  deviceCreated: boolean;
  isFallbackAdapter: boolean;
  preferredCanvasFormat: string | null;
  timestampQuerySupported: boolean;
  features: string[];
  limits: Record<string, number>;
  adapterInfo: Record<string, string>;
  timingsMs: {
    adapterRequestMs: number | null;
    deviceRequestMs: number | null;
    totalInitMs: number;
  };
  error: string | null;
}

export interface WebGL2CapabilityInfo {
  available: boolean;
  renderer: string | null;
  vendor: string | null;
  maxTextureSize: number | null;
  initMs: number;
}

export interface GraphicsCapabilitiesReport {
  timestamp: string;
  userAgent: string;
  webgpu: WebGPUCapabilityInfo;
  webgl2: WebGL2CapabilityInfo;
  software2dAvailable: boolean;
  recommendedBackend: ResolvedBackendKind;
}

export interface DisplayTextureHandle {
  id: number;
  w: number;
  h: number;
  nearest: boolean;
  native: unknown;
}

export interface DisplayBackend {
  readonly kind: ResolvedBackendKind;
  readonly canvas: HTMLCanvasElement;
  readonly gl: WebGL2RenderingContext | null;
  readonly sharedViewsSupported: boolean;
  init(stage: HTMLElement): Promise<boolean>;
  resize(w: number, h: number, scale: number, cssW: number, cssH: number): void;
  createTexture(w: number, h: number): DisplayTextureHandle;
  setFilter(tex: DisplayTextureHandle, nearest: boolean): void;
  resizeTexture(tex: DisplayTextureHandle, w: number, h: number): void;
  uploadRect(
    tex: DisplayTextureHandle,
    buffer: ArrayBufferLike,
    address: number,
    stride: number,
    x: number,
    y: number,
    w: number,
    h: number,
    srcView?: Uint8Array | null
  ): number;
  importBitmap(tex: DisplayTextureHandle | null, bitmap: ImageBitmap, w: number, h: number): DisplayTextureHandle;
  deleteTexture(tex: DisplayTextureHandle | null | undefined): void;
  beginScene(clearBg: boolean, screenW: number, screenH: number): void;
  drawWallpaper(
    source: CanvasImageSource | null,
    serial: number,
    fill: number,
    srcW: number,
    srcH: number,
    screenW: number,
    screenH: number
  ): void;
  drawQuad(
    tex: DisplayTextureHandle,
    x: number,
    y: number,
    w: number,
    h: number,
    swizzle: boolean,
    flip: boolean,
    opaque: boolean,
    fade: number
  ): void;
  endScene(): void;
  shot(): string;
  getDeviceLostCount(): number;
  destroy(): void;
}

export async function detectGraphicsCapabilities(): Promise<GraphicsCapabilitiesReport> {
  const tStart = performance.now();
  const secureContext = typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false;
  const nav = typeof navigator !== 'undefined' ? (navigator as any) : null;
  const gpu = nav && 'gpu' in nav ? nav.gpu : null;

  const webgpu: WebGPUCapabilityInfo = {
    secureContext,
    navigatorGpuPresent: Boolean(gpu),
    adapterAvailable: false,
    deviceCreated: false,
    isFallbackAdapter: false,
    preferredCanvasFormat: null,
    timestampQuerySupported: false,
    features: [],
    limits: {},
    adapterInfo: {},
    timingsMs: {
      adapterRequestMs: null,
      deviceRequestMs: null,
      totalInitMs: 0,
    },
    error: null,
  };

  if (!secureContext) {
    webgpu.error = 'Not a secure context (window.isSecureContext is false)';
  } else if (!gpu) {
    webgpu.error = 'navigator.gpu is unavailable';
  } else {
    try {
      webgpu.preferredCanvasFormat = typeof gpu.getPreferredCanvasFormat === 'function'
        ? gpu.getPreferredCanvasFormat()
        : 'bgra8unorm';

      const tAd0 = performance.now();
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      webgpu.timingsMs.adapterRequestMs = Number((performance.now() - tAd0).toFixed(2));

      if (!adapter) {
        webgpu.error = 'requestAdapter returned null';
      } else {
        webgpu.adapterAvailable = true;
        webgpu.isFallbackAdapter = Boolean(adapter.isFallbackAdapter);
        webgpu.features = Array.from(adapter.features || []);
        webgpu.timestampQuerySupported = Boolean(adapter.features?.has?.('timestamp-query'));

        const rawInfo = adapter.info || {};
        webgpu.adapterInfo = {
          vendor: String(rawInfo.vendor || ''),
          architecture: String(rawInfo.architecture || ''),
          device: String(rawInfo.device || ''),
          description: String(rawInfo.description || ''),
        };

        const lim = adapter.limits || {};
        const limitKeys = [
          'maxTextureDimension2D',
          'maxBindGroups',
          'maxStorageBufferBindingSize',
          'maxBufferSize',
          'maxColorAttachments',
          'maxComputeWorkgroupSizeX',
          'maxComputeWorkgroupsPerDimension',
        ];
        for (const k of limitKeys) {
          if (typeof lim[k] === 'number') webgpu.limits[k] = lim[k];
        }

        const requiredFeatures: string[] = [];
        if (webgpu.timestampQuerySupported) requiredFeatures.push('timestamp-query');

        const tDev0 = performance.now();
        const device = await adapter.requestDevice({ requiredFeatures });
        webgpu.timingsMs.deviceRequestMs = Number((performance.now() - tDev0).toFixed(2));
        webgpu.deviceCreated = Boolean(device);
        try {
          device.destroy?.();
        } catch {}
      }
    } catch (err: any) {
      webgpu.error = err?.message || String(err);
    }
  }
  webgpu.timingsMs.totalInitMs = Number((performance.now() - tStart).toFixed(2));

  // Probe WebGL2
  const tGl0 = performance.now();
  const webgl2: WebGL2CapabilityInfo = {
    available: false,
    renderer: null,
    vendor: null,
    maxTextureSize: null,
    initMs: 0,
  };
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { alpha: false, powerPreference: 'high-performance' });
    if (gl) {
      webgl2.available = true;
      webgl2.maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE);
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      if (dbg) {
        webgl2.vendor = gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL);
        webgl2.renderer = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL);
      } else {
        webgl2.vendor = gl.getParameter(gl.VENDOR);
        webgl2.renderer = gl.getParameter(gl.RENDERER);
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {}
  webgl2.initMs = Number((performance.now() - tGl0).toFixed(2));

  const software2dAvailable = typeof document !== 'undefined' && Boolean(document.createElement('canvas').getContext('2d'));
  const webgpuQualified = webgpu.deviceCreated && !webgpu.isFallbackAdapter;
  const recommendedBackend: ResolvedBackendKind = webgpuQualified
    ? 'webgpu'
    : webgl2.available
    ? 'webgl2'
    : 'software';

  return {
    timestamp: new Date().toISOString(),
    userAgent: typeof navigator !== 'undefined' ? navigator.userAgent : '',
    webgpu,
    webgl2,
    software2dAvailable,
    recommendedBackend,
  };
}

export interface MultiAdapterProbeEntry {
  powerPreference: 'low-power' | 'high-performance';
  adapterAvailable: boolean;
  deviceCreated: boolean;
  isFallbackAdapter: boolean;
  vendor: string;
  architecture: string;
  device: string;
  description: string;
  adapterRequestMs: number | null;
  deviceRequestMs: number | null;
  timestampQuerySupported: boolean;
  features: string[];
  limits: Record<string, number>;
  error: string | null;
}

export interface MultiAdapterReport {
  timestamp: string;
  secureContext: boolean;
  lowPower: MultiAdapterProbeEntry;
  highPerformance: MultiAdapterProbeEntry;
  distinctPhysicalGpus: boolean;
  distinctReason: string;
  webgl2LowPowerRenderer: string | null;
  webgl2HighPerfRenderer: string | null;
}

async function probeAdapterByPref(powerPreference: 'low-power' | 'high-performance'): Promise<MultiAdapterProbeEntry> {
  const entry: MultiAdapterProbeEntry = {
    powerPreference,
    adapterAvailable: false,
    deviceCreated: false,
    isFallbackAdapter: false,
    vendor: '',
    architecture: '',
    device: '',
    description: '',
    adapterRequestMs: null,
    deviceRequestMs: null,
    timestampQuerySupported: false,
    features: [],
    limits: {},
    error: null,
  };
  const gpu = typeof navigator !== 'undefined' ? (navigator as any).gpu : null;
  if (!window.isSecureContext || !gpu) {
    entry.error = !window.isSecureContext ? 'Insecure context' : 'navigator.gpu unavailable';
    return entry;
  }
  try {
    const t0 = performance.now();
    const adapter = await gpu.requestAdapter({ powerPreference });
    entry.adapterRequestMs = Number((performance.now() - t0).toFixed(2));
    if (!adapter) {
      entry.error = 'requestAdapter returned null';
      return entry;
    }
    entry.adapterAvailable = true;
    entry.isFallbackAdapter = Boolean(adapter.isFallbackAdapter);
    const info = adapter.info || {};
    entry.vendor = String(info.vendor || '');
    entry.architecture = String(info.architecture || '');
    entry.device = String(info.device || '');
    entry.description = String(info.description || '');
    entry.features = Array.from(adapter.features || []);
    entry.timestampQuerySupported = Boolean(adapter.features?.has?.('timestamp-query'));
    const lim = adapter.limits || {};
    for (const k of ['maxTextureDimension2D', 'maxBindGroups', 'maxStorageBufferBindingSize', 'maxBufferSize', 'maxComputeWorkgroupSizeX']) {
      if (typeof lim[k] === 'number') entry.limits[k] = lim[k];
    }
    const reqFeat = entry.timestampQuerySupported ? ['timestamp-query'] : [];
    const td0 = performance.now();
    const dev = await adapter.requestDevice({ requiredFeatures: reqFeat });
    entry.deviceRequestMs = Number((performance.now() - td0).toFixed(2));
    entry.deviceCreated = Boolean(dev);
    try { dev?.destroy?.(); } catch {}
  } catch (err: any) {
    entry.error = err?.message || String(err);
  }
  return entry;
}

function getWebGL2Renderer(powerPreference: 'low-power' | 'high-performance'): string | null {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2', { powerPreference });
    if (!gl) return null;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const r = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return r ? String(r) : null;
  } catch {
    return null;
  }
}

export async function detectMultiAdapterCapabilities(): Promise<MultiAdapterReport> {
  const lowPower = await probeAdapterByPref('low-power');
  const highPerformance = await probeAdapterByPref('high-performance');

  const key = (e: MultiAdapterProbeEntry) => `${e.vendor}|${e.architecture}|${e.device}|${e.description}`.toLowerCase();
  const distinctPhysicalGpus =
    lowPower.deviceCreated &&
    highPerformance.deviceCreated &&
    key(lowPower) !== key(highPerformance);

  const distinctReason = !lowPower.deviceCreated || !highPerformance.deviceCreated
    ? 'One or both adapters failed to create a GPUDevice'
    : distinctPhysicalGpus
    ? `Distinct adapters detected: low-power=(${key(lowPower)}) vs high-performance=(${key(highPerformance)})`
    : `Both powerPreference requests resolved to the same adapter (${key(lowPower)})`;

  return {
    timestamp: new Date().toISOString(),
    secureContext: typeof window !== 'undefined' ? Boolean(window.isSecureContext) : false,
    lowPower,
    highPerformance,
    distinctPhysicalGpus,
    distinctReason,
    webgl2LowPowerRenderer: getWebGL2Renderer('low-power'),
    webgl2HighPerfRenderer: getWebGL2Renderer('high-performance'),
  };
}
