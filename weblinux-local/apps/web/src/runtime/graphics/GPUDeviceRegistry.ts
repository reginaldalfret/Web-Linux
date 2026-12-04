/**
 * Stage 3 — GPUDeviceRegistry
 *
 * Independently probes, creates, tracks, and destroys WebGPU devices for
 * 'low-power' and 'high-performance' adapters, verifying whether they
 * represent distinct physical GPUs.
 */

export type LogicalGpuRole = 'low-power' | 'high-performance';

export interface RegisteredGpuDevice {
  role: LogicalGpuRole;
  adapter: any;
  device: any;
  vendor: string;
  architecture: string;
  deviceId: string;
  description: string;
  identityKey: string;
  timestampQuerySupported: boolean;
  adapterMs: number;
  deviceMs: number;
  lost: boolean;
  lostReason: string | null;
  allocatedTextures: number;
  allocatedBuffers: number;
  estimatedBytes: number;
}

export class GPUDeviceRegistry {
  private devices = new Map<LogicalGpuRole, RegisteredGpuDevice>();
  public distinctPhysicalGpus = false;

  public async discoverAndInit(): Promise<{
    lowPower: RegisteredGpuDevice | null;
    highPerformance: RegisteredGpuDevice | null;
    distinctPhysicalGpus: boolean;
  }> {
    this.destroyAll();
    const lp = await this.initRole('low-power');
    const hp = await this.initRole('high-performance');

    if (lp && hp) {
      this.distinctPhysicalGpus = lp.identityKey !== hp.identityKey;
    } else {
      this.distinctPhysicalGpus = false;
    }

    return { lowPower: lp, highPerformance: hp, distinctPhysicalGpus: this.distinctPhysicalGpus };
  }

  private async initRole(role: LogicalGpuRole): Promise<RegisteredGpuDevice | null> {
    const gpu = typeof navigator !== 'undefined' ? (navigator as any).gpu : null;
    if (!window.isSecureContext || !gpu) return null;

    const t0 = performance.now();
    const adapter = await gpu.requestAdapter({ powerPreference: role });
    const adapterMs = Number((performance.now() - t0).toFixed(2));
    if (!adapter || adapter.isFallbackAdapter) return null;

    const ts = Boolean(adapter.features?.has?.('timestamp-query'));
    const t1 = performance.now();
    const device = await adapter.requestDevice({
      requiredFeatures: ts ? ['timestamp-query'] : [],
    });
    const deviceMs = Number((performance.now() - t1).toFixed(2));

    const info = adapter.info || {};
    const vendor = String(info.vendor || '');
    const architecture = String(info.architecture || '');
    const deviceId = String(info.device || '');
    const description = String(info.description || '');
    const identityKey = `${vendor}|${architecture}|${deviceId}|${description}`.toLowerCase();

    const rec: RegisteredGpuDevice = {
      role,
      adapter,
      device,
      vendor,
      architecture,
      deviceId,
      description,
      identityKey,
      timestampQuerySupported: ts,
      adapterMs,
      deviceMs,
      lost: false,
      lostReason: null,
      allocatedTextures: 0,
      allocatedBuffers: 0,
      estimatedBytes: 0,
    };

    device.lost.then((lostInfo: any) => {
      rec.lost = true;
      rec.lostReason = lostInfo?.message || lostInfo?.reason || 'device lost';
    });

    this.devices.set(role, rec);
    return rec;
  }

  public get(role: LogicalGpuRole): RegisteredGpuDevice | null {
    const d = this.devices.get(role) || null;
    return d && !d.lost ? d : null;
  }

  public getAnyHealthy(): RegisteredGpuDevice | null {
    return this.get('high-performance') || this.get('low-power');
  }

  public trackResource(role: LogicalGpuRole, kind: 'texture' | 'buffer', deltaCount: number, deltaBytes: number): void {
    const d = this.devices.get(role);
    if (!d) return;
    if (kind === 'texture') d.allocatedTextures = Math.max(0, d.allocatedTextures + deltaCount);
    else d.allocatedBuffers = Math.max(0, d.allocatedBuffers + deltaCount);
    d.estimatedBytes = Math.max(0, d.estimatedBytes + deltaBytes);
  }

  public destroyAll(): void {
    for (const d of this.devices.values()) {
      try {
        d.device?.destroy?.();
      } catch {}
    }
    this.devices.clear();
    this.distinctPhysicalGpus = false;
  }
}
