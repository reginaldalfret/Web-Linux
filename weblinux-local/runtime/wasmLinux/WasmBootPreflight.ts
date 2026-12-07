/**
 * Phase 34.1 — WebAssembly Engine Boot-Support Preflight
 * Verifies required WebAssembly proposals (shared-memory/threads, bulk-memory, simd128)
 * before compiling or instantiating single-memory (`env.kernel_memory`) wasm32 kernels.
 */

export interface WasmFeatureProbe {
  id: string;
  why: string;
  bytes: Uint8Array;
}

export interface WasmBootPreflightReport {
  ok: boolean;
  missing: Array<{ id: string; why: string }>;
  message: string;
}

const WASM_HDR = [0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00];

export const WASM_FEATURE_PROBES: readonly WasmFeatureProbe[] = [
  {
    id: 'shared-memory',
    why: 'env.kernel_memory requires shared WebAssembly.Memory (threads + crossOriginIsolated)',
    bytes: new Uint8Array([...WASM_HDR, 0x05, 0x04, 0x01, 0x03, 0x01, 0x01]),
  },
  {
    id: 'bulk-memory',
    why: 'kernel memcpy/memset lower to memory.copy/memory.fill',
    bytes: new Uint8Array([
      ...WASM_HDR,
      0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
      0x03, 0x02, 0x01, 0x00,
      0x05, 0x03, 0x01, 0x00, 0x01,
      0x0a, 0x0e, 0x01, 0x0c, 0x00,
      0x41, 0x00, 0x41, 0x00, 0x41, 0x00,
      0xfc, 0x0a, 0x00, 0x00,
      0x0b,
    ]),
  },
  {
    id: 'simd128',
    why: 'wasm32 userspace modules use fixed-width 128-bit SIMD',
    bytes: new Uint8Array([
      ...WASM_HDR,
      0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
      0x03, 0x02, 0x01, 0x00,
      0x0a, 0x17, 0x01, 0x15, 0x00,
      0xfd, 0x0c, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
      0x1a,
      0x0b,
    ]),
  },
];

export function runWasmBootPreflight(
  validateFn: (bytes: Uint8Array) => boolean = (b) => WebAssembly.validate(b as unknown as BufferSource),
): WasmBootPreflightReport {
  const missing: Array<{ id: string; why: string }> = [];
  for (const probe of WASM_FEATURE_PROBES) {
    let ok = false;
    try {
      ok = validateFn(probe.bytes);
    } catch {
      ok = false;
    }
    if (!ok) {
      missing.push({ id: probe.id, why: probe.why });
    }
  }
  if (missing.length === 0) {
    return { ok: true, missing, message: '' };
  }
  const message = `WebAssembly engine lacks required feature(s): ${missing.map((m) => m.id).join(', ')}`;
  return { ok: false, missing, message };
}
