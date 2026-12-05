export type CapabilitySupport = 'SUPPORTED' | 'DEGRADED' | 'UNAVAILABLE';

export interface CapabilityEntry {
  status: CapabilitySupport;
  detail: string;
}

export interface RuntimeCapabilityReport {
  webAssembly: CapabilityEntry;
  wasm64Memory64: CapabilityEntry;
  sharedArrayBuffer: CapabilityEntry;
  crossOriginIsolated: CapabilityEntry;
  webGL2: CapabilityEntry;
  webGPU: CapabilityEntry;
  opfs: CapabilityEntry;
  hardwareConcurrency: CapabilityEntry;
  storageQuota: CapabilityEntry;
}

// Minimal valid Wasm module: magic + version (8 bytes)
const MINIMAL_WASM = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
// Minimal Wasm module declaring 1 memory64 (flags=0x04, initial=1)
const MINIMAL_MEMORY64_WASM = new Uint8Array([
  0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
  0x05, 0x03, 0x01, 0x04, 0x01,
]);

export async function probeRuntimeCapabilities(): Promise<RuntimeCapabilityReport> {
  // 1. WebAssembly
  let webAssembly: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'WebAssembly unavailable' };
  try {
    if (typeof WebAssembly !== 'undefined' && WebAssembly.validate(MINIMAL_WASM)) {
      webAssembly = { status: 'SUPPORTED', detail: 'WebAssembly.validate passed' };
    }
  } catch (e: any) {
    webAssembly = { status: 'UNAVAILABLE', detail: e?.message || 'WebAssembly validation failed' };
  }

  // 2. wasm64 / Memory64
  let wasm64Memory64: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'Memory64 not supported' };
  try {
    if (typeof WebAssembly !== 'undefined' && WebAssembly.validate(MINIMAL_MEMORY64_WASM)) {
      wasm64Memory64 = { status: 'SUPPORTED', detail: 'Memory64 (i64) validated' };
    }
  } catch (e: any) {
    wasm64Memory64 = { status: 'UNAVAILABLE', detail: e?.message || 'Memory64 validation failed' };
  }

  // 3. SharedArrayBuffer
  let sharedArrayBuffer: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'SharedArrayBuffer unavailable' };
  try {
    if (typeof SharedArrayBuffer !== 'undefined' && typeof Atomics !== 'undefined') {
      const sab = new SharedArrayBuffer(4);
      const view = new Int32Array(sab);
      Atomics.store(view, 0, 1);
      if (Atomics.load(view, 0) === 1) {
        sharedArrayBuffer = { status: 'SUPPORTED', detail: 'SharedArrayBuffer + Atomics operational' };
      }
    }
  } catch (e: any) {
    sharedArrayBuffer = { status: 'UNAVAILABLE', detail: e?.message || 'SharedArrayBuffer blocked' };
  }

  // 4. crossOriginIsolated
  const isolated = Boolean((globalThis as any).crossOriginIsolated);
  const crossOriginIsolated: CapabilityEntry = isolated
    ? { status: 'SUPPORTED', detail: 'COOP/COEP active (crossOriginIsolated=true)' }
    : { status: 'UNAVAILABLE', detail: 'crossOriginIsolated=false (missing COOP/COEP headers)' };

  // 5. WebGL2
  let webGL2: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'WebGL2 unavailable' };
  try {
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2');
      if (gl) {
        webGL2 = { status: 'SUPPORTED', detail: 'WebGL2 context created' };
      }
    } else if (typeof OffscreenCanvas !== 'undefined') {
      const gl = new OffscreenCanvas(1, 1).getContext('webgl2');
      if (gl) webGL2 = { status: 'SUPPORTED', detail: 'OffscreenCanvas WebGL2 context created' };
    }
  } catch (e: any) {
    webGL2 = { status: 'UNAVAILABLE', detail: e?.message || 'WebGL2 context creation failed' };
  }

  // 6. WebGPU (actual adapter probe)
  let webGPU: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'navigator.gpu unavailable' };
  try {
    const gpu = typeof navigator !== 'undefined' ? (navigator as any).gpu : null;
    if (gpu && typeof gpu.requestAdapter === 'function') {
      const adapter = await gpu.requestAdapter();
      if (adapter) {
        const vendor = adapter.info?.vendor || 'unknown';
        webGPU = { status: 'SUPPORTED', detail: `WebGPU adapter active (${vendor})` };
      } else {
        webGPU = { status: 'DEGRADED', detail: 'navigator.gpu present but requestAdapter() returned null' };
      }
    }
  } catch (e: any) {
    webGPU = { status: 'DEGRADED', detail: e?.message || 'WebGPU adapter probe failed' };
  }

  // 7. OPFS
  let opfs: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'navigator.storage.getDirectory unavailable' };
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : null;
    if (storage && typeof storage.getDirectory === 'function') {
      const root = await storage.getDirectory();
      opfs = root
        ? { status: 'SUPPORTED', detail: 'OPFS root directory accessible' }
        : { status: 'DEGRADED', detail: 'OPFS root directory returned null' };
    }
  } catch (e: any) {
    opfs = { status: 'DEGRADED', detail: e?.message || 'OPFS probe failed' };
  }

  // 8. Hardware concurrency
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 0 : 0;
  const hardwareConcurrency: CapabilityEntry =
    cores >= 2
      ? { status: 'SUPPORTED', detail: `${cores} logical cores` }
      : cores === 1
      ? { status: 'DEGRADED', detail: '1 logical core (worker contention likely)' }
      : { status: 'UNAVAILABLE', detail: 'hardwareConcurrency unavailable' };

  // 9. Storage quota
  let storageQuota: CapabilityEntry = { status: 'UNAVAILABLE', detail: 'navigator.storage.estimate unavailable' };
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : null;
    if (storage && typeof storage.estimate === 'function') {
      const est = await storage.estimate();
      const quotaMB = Math.round((est.quota || 0) / (1024 * 1024));
      const availMB = Math.round(((est.quota || 0) - (est.usage || 0)) / (1024 * 1024));
      storageQuota =
        availMB >= 512
          ? { status: 'SUPPORTED', detail: `${availMB} MiB available of ${quotaMB} MiB quota` }
          : { status: 'DEGRADED', detail: `Low storage quota: ${availMB} MiB available` };
    }
  } catch (e: any) {
    storageQuota = { status: 'DEGRADED', detail: e?.message || 'storage.estimate failed' };
  }

  return {
    webAssembly,
    wasm64Memory64,
    sharedArrayBuffer,
    crossOriginIsolated,
    webGL2,
    webGPU,
    opfs,
    hardwareConcurrency,
    storageQuota,
  };
}
