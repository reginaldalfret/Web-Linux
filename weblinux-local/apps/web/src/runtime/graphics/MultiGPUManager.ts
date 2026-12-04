/**
 * Dual GPU Performance Directive — MultiGPUManager
 *
 * Coordinates concurrent GPU execution, partitioned compute workloads,
 * dynamic measurement-driven scheduling, and per-adapter telemetry.
 */

import { GPUDeviceRegistry, type RegisteredGpuDevice } from './GPUDeviceRegistry';
import { GPUTransferManager } from './GPUTransferManager';
import { GPUWorkloadScheduler } from './GPUWorkloadScheduler';
import { GPUPerformanceMonitor } from './GPUPerformanceMonitor';

const MULTI_GPU_BENCH_WGSL = /* wgsl */ `
struct Params {
  count: u32,
  iterations: u32,
};
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> src: array<u32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let i = gid.x;
  if (i >= params.count) { return; }
  var p = src[i];
  for (var k = 0u; k < params.iterations; k++) {
    p = ((p & 0xffu) << 16u) | (p & 0xff00ff00u) | ((p >> 16u) & 0xffu);
    p = p ^ 0x01010101u;
  }
  dst[i] = p;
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

  private async runComputeSlice(dev: RegisteredGpuDevice, pixelCount: number, iterations = 16): Promise<number> {
    const byteSize = pixelCount * 4;
    const mod = dev.device.createShaderModule({ code: MULTI_GPU_BENCH_WGSL });
    const pipe = dev.device.createComputePipeline({ layout: 'auto', compute: { module: mod, entryPoint: 'main' } });
    const paramBuf = dev.device.createBuffer({ size: 16, usage: 0x40 | 0x8 });
    dev.device.queue.writeBuffer(paramBuf, 0, new Uint32Array([pixelCount, iterations, 0, 0]));
    const srcBuf = dev.device.createBuffer({ size: byteSize, usage: 0x80 | 0x8 });
    const dstBuf = dev.device.createBuffer({ size: byteSize, usage: 0x80 | 0x4 });
    const data = new Uint32Array(pixelCount);
    data.fill(0xff336699);
    dev.device.queue.writeBuffer(srcBuf, 0, data);
    const bg = dev.device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: { buffer: srcBuf } },
        { binding: 2, resource: { buffer: dstBuf } },
      ],
    });
    // Warmup 1 pass
    {
      const enc = dev.device.createCommandEncoder();
      const cp = enc.beginComputePass();
      cp.setPipeline(pipe);
      cp.setBindGroup(0, bg);
      cp.dispatchWorkgroups(Math.ceil(pixelCount / 256));
      cp.end();
      dev.device.queue.submit([enc.finish()]);
      await dev.device.queue.onSubmittedWorkDone();
    }
    const t0 = performance.now();
    const enc = dev.device.createCommandEncoder();
    const cp = enc.beginComputePass();
    cp.setPipeline(pipe);
    cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(Math.ceil(pixelCount / 256));
    cp.end();
    dev.device.queue.submit([enc.finish()]);
    await dev.device.queue.onSubmittedWorkDone();
    const dt = Number((performance.now() - t0).toFixed(3));
    paramBuf.destroy();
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
      compute4kPartitioned: {},
      simultaneousDualQueue1080pMs: null,
      crossDeviceTransfers: [],
      schedulerDecisions: [],
    };

    const mpix1080 = (1920 * 1080) / 1e6;
    const mpix4k = (3840 * 2160) / 1e6;

    if (lp) {
      const t1080 = await this.runComputeSlice(lp, 1920 * 1080, 16);
      out.compute1080p.lowPowerMs = t1080;
      this.scheduler.updateThroughput('low-power', mpix1080 / (t1080 / 1000), t1080);
      out.compute1440p.lowPowerMs = await this.runComputeSlice(lp, 2560 * 1440, 16);
    }
    if (hp) {
      const t1080 = await this.runComputeSlice(hp, 1920 * 1080, 16);
      out.compute1080p.highPerfMs = t1080;
      this.scheduler.updateThroughput('high-performance', mpix1080 / (t1080 / 1000), t1080);
      out.compute1440p.highPerfMs = await this.runComputeSlice(hp, 2560 * 1440, 16);
    }

    if (lp && hp) {
      const tSim0 = performance.now();
      await Promise.all([
        this.runComputeSlice(lp, 1920 * 1080, 16),
        this.runComputeSlice(hp, 1920 * 1080, 16),
      ]);
      out.simultaneousDualQueue1080pMs = Number((performance.now() - tSim0).toFixed(3));

      // Partitioned 4K compute across both queues
      const split = this.scheduler.computePartitionSplit(20, 0);
      const total4k = 3840 * 2160;
      const hpCount = Math.floor(total4k * (split.hpShare || 0.5));
      const lpCount = total4k - hpCount;
      const tPart0 = performance.now();
      await Promise.all([
        this.runComputeSlice(hp, hpCount, 16),
        this.runComputeSlice(lp, lpCount, 16),
      ]);
      const partMs = Number((performance.now() - tPart0).toFixed(3));
      out.compute4kPartitioned = {
        hpShare: split.hpShare,
        lpShare: split.lpShare,
        wallMs: partMs,
        throughputMPixSec: Number((mpix4k / (partMs / 1000)).toFixed(2)),
      };

      for (const [w, h] of [[1280, 720], [1920, 1080], [2560, 1440]]) {
        out.crossDeviceTransfers.push(await this.transfer.transferTextureAcrossDevices(lp, hp, w, h));
      }
    }

    out.schedulerDecisions = [
      this.scheduler.schedule('desktop_composition'),
      this.scheduler.schedule('partitioned_compute', 0, 20),
      this.scheduler.schedule('gpu_compute', 12.0, 20),
    ].map(({ targetDevice: _td, secondaryDevice: _sd, ...rest }) => rest);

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
