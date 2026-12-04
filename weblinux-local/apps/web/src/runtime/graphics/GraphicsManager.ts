/**
 * Stage 6 — Graphics Backend Manager
 *
 * Manages configurable backend selection:
 *   graphics.backend = 'auto' | 'webgpu' | 'webgl2' | 'software'
 * with safe automatic fallback: WebGPU -> WebGL2 -> Software.
 */

import {
  detectGraphicsCapabilities,
  type DisplayBackend,
  type GraphicsBackendKind,
  type GraphicsCapabilitiesReport,
  type ResolvedBackendKind,
} from './GraphicsCapabilities';
import { WebGPUBackend } from './WebGPUBackend';
import { WebGL2Backend } from './WebGL2Backend';
import { SoftwareBackend } from './SoftwareBackend';

const STORAGE_KEY = 'weblinux.graphics.backend';

export function resolveConfiguredBackend(): GraphicsBackendKind {
  if (typeof window !== 'undefined') {
    const q = new URLSearchParams(window.location.search);
    const raw = (q.get('graphics') || q.get('backend') || '').toLowerCase();
    if (raw === 'webgpu' || raw === 'webgl2' || raw === 'software' || raw === 'auto') {
      return raw;
    }
    const cfg = (window as any).rvGraphicsConfig?.backend;
    if (cfg === 'webgpu' || cfg === 'webgl2' || cfg === 'software' || cfg === 'auto') {
      return cfg;
    }
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved === 'webgpu' || saved === 'webgl2' || saved === 'software' || saved === 'auto') {
        return saved;
      }
    } catch {}
  }
  return 'auto';
}

export class GraphicsManager {
  private configured: GraphicsBackendKind = resolveConfiguredBackend();
  private activeBackend: DisplayBackend | null = null;
  private lastCapabilities: GraphicsCapabilitiesReport | null = null;
  private fallbackReason: string | null = null;

  public getConfiguredBackend(): GraphicsBackendKind {
    return this.configured;
  }

  public setConfiguredBackend(kind: GraphicsBackendKind): void {
    this.configured = kind;
    try {
      localStorage.setItem(STORAGE_KEY, kind);
    } catch {}
  }

  public getActiveBackend(): DisplayBackend | null {
    return this.activeBackend;
  }

  public getFallbackReason(): string | null {
    return this.fallbackReason;
  }

  public async getCapabilities(refresh = false): Promise<GraphicsCapabilitiesReport> {
    if (!this.lastCapabilities || refresh) {
      this.lastCapabilities = await detectGraphicsCapabilities();
    }
    return this.lastCapabilities;
  }

  public async createBackend(
    stage: HTMLElement,
    requested?: GraphicsBackendKind
  ): Promise<{ backend: DisplayBackend; resolved: ResolvedBackendKind; fallbackReason: string | null }> {
    const target = requested ?? this.configured;
    this.fallbackReason = null;

    const order: ResolvedBackendKind[] =
      target === 'webgpu'
        ? ['webgpu', 'webgl2', 'software']
        : target === 'webgl2'
        ? ['webgl2', 'software']
        : target === 'software'
        ? ['software']
        : ['webgpu', 'webgl2', 'software'];

    for (const candidate of order) {
      let instance: DisplayBackend;
      if (candidate === 'webgpu') {
        instance = new WebGPUBackend((reason) => {
          this.fallbackReason = `WebGPU device lost: ${reason}`;
        });
      } else if (candidate === 'webgl2') {
        instance = new WebGL2Backend();
      } else {
        instance = new SoftwareBackend();
      }

      try {
        const ok = await instance.init(stage);
        if (ok) {
          this.activeBackend = instance;
          return { backend: instance, resolved: candidate, fallbackReason: this.fallbackReason };
        }
        instance.destroy();
        if (!this.fallbackReason) {
          this.fallbackReason = `${candidate} initialization returned false`;
        }
      } catch (err: any) {
        instance.destroy();
        if (!this.fallbackReason) {
          this.fallbackReason = `${candidate} failed: ${err?.message || String(err)}`;
        }
      }
    }

    throw new Error('All graphics backends (webgpu, webgl2, software) failed to initialize.');
  }
}

export const graphicsManager = new GraphicsManager();
