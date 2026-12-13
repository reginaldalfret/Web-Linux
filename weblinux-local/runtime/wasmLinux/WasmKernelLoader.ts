/**
 * Phase 34 — WebAssembly Linux Kernel Loader & Verifier
 * Validates kernel SHA-256 integrity, WebAssembly binary validity, and required exports/imports.
 */

import { AdaptiveCacheManager } from '../cache/AdaptiveCacheManager.ts';

export interface KernelArtifactSpec {
  abiVersion: string;
  expectedSha256?: string;
  requiredExports: string[];
}

export interface LoadedKernelArtifact {
  module: WebAssembly.Module;
  sha256: string;
  sizeBytes: number;
  compileMs: number;
  exports: string[];
  imports: Array<{ module: string; name: string; kind: string }>;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export class WasmKernelLoader {
  public async loadAndVerify(wasmBytes: Uint8Array, spec: KernelArtifactSpec): Promise<LoadedKernelArtifact> {
    const cache = AdaptiveCacheManager.getInstance();
    if (spec.expectedSha256) {
      const cacheKey = {
        namespace: 'wasm-kernel-module',
        artifactHash: spec.expectedSha256.toLowerCase(),
        architecture: 'wasm32',
        abiVersion: spec.abiVersion,
      };
      const cached = cache.getWasmModule(cacheKey);
      if (cached) {
        const exportSet = new Set(cached.exports);
        const missing = spec.requiredExports.filter((req) => !exportSet.has(req));
        if (missing.length === 0) {
          return {
            module: cached.module,
            sha256: cached.sha256,
            sizeBytes: wasmBytes.byteLength,
            compileMs: 0,
            exports: cached.exports,
            imports: cached.imports,
          };
        }
      }
    }

    if (!WebAssembly.validate(wasmBytes)) {
      throw new Error('WasmKernelLoader: kernel failed WebAssembly.validate()');
    }

    const sha256 = await computeSha256Hex(wasmBytes);
    if (spec.expectedSha256 && sha256 !== spec.expectedSha256.toLowerCase()) {
      cache.recordCorruption();
      throw new Error(`WasmKernelLoader: SHA-256 mismatch (expected ${spec.expectedSha256}, got ${sha256})`);
    }

    const t0 = performance.now();
    const copy = new Uint8Array(wasmBytes.byteLength);
    copy.set(wasmBytes);
    const module = await WebAssembly.compile(copy);
    const compileMs = Number((performance.now() - t0).toFixed(3));

    const exports = WebAssembly.Module.exports(module).map((e) => e.name);
    const exportSet = new Set(exports);
    const missing = spec.requiredExports.filter((req) => !exportSet.has(req));
    if (missing.length > 0) {
      throw new Error(`WasmKernelLoader: missing required kernel exports: ${missing.join(', ')}`);
    }

    const imports = WebAssembly.Module.imports(module).map((i) => ({
      module: i.module,
      name: i.name,
      kind: i.kind,
    }));

    cache.putWasmModule(
      {
        namespace: 'wasm-kernel-module',
        artifactHash: sha256,
        architecture: 'wasm32',
        abiVersion: spec.abiVersion,
      },
      { module, exports, imports, sha256, compileMs }
    );

    return {
      module,
      sha256,
      sizeBytes: wasmBytes.byteLength,
      compileMs,
      exports,
      imports,
    };
  }
}
