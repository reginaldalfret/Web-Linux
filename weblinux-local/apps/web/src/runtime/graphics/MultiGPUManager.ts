/**
 * Stage 3-6 — MultiGPUManager
 *
 * Coordinates GPUDeviceRegistry, GPUWorkloadScheduler, GPUTransferManager,
 * and GPUPerformanceMonitor, and runs Stage 6 multi-GPU / cross-device benchmarks.
 */

import { GPUDeviceRegistry, type RegisteredGpuDevice } from './GPUDeviceRegistry';
import { GPUTransferManager } from './GPUTransferManager';
import { GPUWorkloadScheduler } from './GPUWorkloadScheduler';
import { GPUPerformanceMonitor } from './GPUPerformanceMonitor';

const MULTI_GPU_BENCH_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> src: array<u32>;
@group(0) @binding(1) var<storage, read_write> dst: array<u32>;
@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= arrayLength(&src)) { return; }
  let p = src[i];
  dst[i] = ((p & 0xffu) << 16u) | (p & 0xff00ff00u) | ((p >> 16u) & 0xffu);
}
`;

export class MultiGPUManager {
  public readonly registry = new GPUDeviceRegistry();
  public readonly transfer = new GPUTransferManager();
  public readonly scheduler = new GPUWorkloadScheduler(this.registry);
  public readonly monitor = new GPUPerformanceMonitor();

  private initialized = false;

  public async init() {
    const res = await this.registry.discoverAndInit();
    this.initialized = true;
    return res;
  }

  public getStatus() {
    const lp = this.registry.get('low-power');
    const hp = this.registry.get('high-performance');
    return {
      initialized: this.initialized,
      distinctPhysicalGpus: this.registry.distinctPhysicalGpus,
      lowPower: lp ? { vendor: lp.vendor, architecture: lp.architecture, adapterMs: lp.adapterMs, deviceMs: lp.deviceMs, lost: lp.lost } : null,
      highPerformance: hp ? { vendor: hp.vendor, architecture: hp.architecture, adapterMs: hp.adapterMs, deviceMs: hp.deviceMs, lost: hp.lost } : null,
      monitor: this.monitor.getSummary(),
    };
  }

  private async runComputeOnDevice(dev: RegisteredGpuDevice, width: number, height: number): Promise<number> {
    const count = width * height;
    const byteSize = count * 4;
    const mod = dev.device.createShaderModule({ code: MULTI_GPU_BENCH_WGSL });
    const pipe = dev.device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
    const srcBuf = dev.device.createBuffer({ size: byteSize, usage: 0x80 | 0x8 });
    const dstBuf = dev.device.createBuffer({ size: byteSize, usage: 0x80 | 0x4 });
    const data = new Uint32Array(count);
    data.fill(0xff336699);
    dev.device.queue.writeBuffer(srcBuf, 0, data);
    const bg = dev.device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: srcBuf } },
        { binding: 1, resource: { buffer: dstBuf } },
      ],
    });
    const t0 = performance.now();
    const enc = dev.device.createCommandEncoder();
    const cp = enc.beginComputePass();
    cp.setPipeline(pipe);
    cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(Math.ceil(count / 256));
    cp.end();
    dev.device.queue.submit([enc.finish()]);
    await dev.device.queue.onSubmittedWorkDone();
    const dt = Number((performance.now() - t0).toFixed(3));
    srcBuf.destroy();
    dstBuf.destroy();
    return dt;
  }

  public async runMultiGpuBenchmark() {
    const initRes = await this.init();
    const lp = initRes.lowPower;
    const hp = initRes.highPerformance;

    const out: any = {
      timestamp: new Date().toISOString(),
      distinctPhysicalGpus: initRes.distinctPhysicalGpus,
      lowPowerAdapter: lp ? { vendor: lp.vendor, architecture: lp.architecture, adapterMs: lp.adapterMs, deviceMs: lp.deviceMs } : null,
      highPerfAdapter: hp ? { vendor: hp.vendor, architecture: hp.architecture, adapterMs: hp.adapterMs, deviceMs: hp.deviceMs } : null,
      compute1080p: {},
      compute1440p: {},
      simultaneousDualQueue1080pMs: null,
      crossDeviceTransfers: [],
      schedulerDecisions: [
        this.scheduler.schedule('desktop_composition'),
        this.scheduler.schedule('heavy_shader', 8.0, 2.0),
        this.scheduler.schedule('gpu_compute', 8.0, 15.0),
      ].map(({ targetDevice: _td, ...rest }) => rest),
    };

    if (lp) {
      out.compute1080p.lowPowerMs = await this.runComputeOnDevice(lp, 1920, 1080);
      out.compute1440p.lowPowerMs = await this.runComputeOnDevice(lp, 2560, 1440);
    }
    if (hp) {
      out.compute1080p.highPerfMs = await this.runComputeOnDevice(hp, 1920, 1080);
      out.compute1440p.highPerfMs = await this.runComputeOnDevice(hp, 2560, 1440);
    }
    if (lp && hp) {
      const tSim0 = performance.now();
      await Promise.all([
        this.runComputeOnDevice(lp, 1920, 1080),
        this.runComputeOnDevice(hp, 1920, 1080),
      ]);
      out.simultaneousDualQueue1080pMs = Number((performance.now() - tSim0).toFixed(3));

      for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
        out.crossDeviceTransfers.push(await this.transfer.transferTextureAcrossDevices(lp, hp, w, h));
      }
    }

    this.destroy();
    return out;
  }

  public destroy(): void {
    this.registry.destroyAll();
    this.monitor.clear();
    this.initialized = false;
  }
}

export const multiGpuManager = new MultiGPUManager();
