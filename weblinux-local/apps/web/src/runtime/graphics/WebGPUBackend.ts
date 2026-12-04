/**
 * Stage 3, 4 & 5 — WebGPU Desktop Composition & Compute Backend
 *
 * Implements GPUCanvasContext rendering on a dedicated #display-canvas-webgpu
 * with WGSL shaders matching display.js (swizzle, flip, opaque, fade, premultiplied alpha),
 * GPUTexture upload/caching, GPUBindGroup caching, device.lost recovery,
 * timestamp-query profiling, and a WGSL compute experiment.
 */

import type { DisplayBackend, DisplayTextureHandle } from './GraphicsCapabilities';

const COMPOSITOR_WGSL = /* wgsl */ `
struct Uniforms {
  rect: vec4<f32>,
  screen: vec2<f32>,
  swizzle: u32,
  flip: u32,
  opaque: u32,
  fade: f32,
  _pad0: vec2<f32>,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var corners = array<vec2<f32>, 4>(
    vec2<f32>(0.0, 0.0),
    vec2<f32>(1.0, 0.0),
    vec2<f32>(0.0, 1.0),
    vec2<f32>(1.0, 1.0)
  );
  let corner = corners[vid];
  let px = u.rect.xy + corner * u.rect.zw;
  let ndc = (px / u.screen) * 2.0 - 1.0;
  var out: VsOut;
  out.pos = vec4<f32>(ndc.x, -ndc.y, 0.0, 1.0);
  out.uv = vec2<f32>(corner.x, select(corner.y, 1.0 - corner.y, u.flip != 0u));
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  var c = textureSample(tex, samp, in.uv);
  if (u.swizzle != 0u) {
    c = c.bgra;
  }
  if (u.opaque != 0u) {
    c.a = 1.0;
  }
  return c * u.fade;
}
`;

const COMPUTE_BGRA_WGSL = /* wgsl */ `
struct Params {
  pixelCount: u32,
  alphaScale: f32,
};
@group(0) @binding(0) var<uniform> params: Params;
@group(0) @binding(1) var<storage, read> srcPixels: array<u32>;
@group(0) @binding(2) var<storage, read_write> dstPixels: array<u32>;

@compute @workgroup_size(256)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let idx = gid.x;
  if (idx >= params.pixelCount) {
    return;
  }
  let p = srcPixels[idx];
  let b = p & 0xffu;
  let g = (p >> 8u) & 0xffu;
  let r = (p >> 16u) & 0xffu;
  let a = (p >> 24u) & 0xffu;
  dstPixels[idx] = r | (g << 8u) | (b << 16u) | (a << 24u);
}
`;

interface GpuTexWrap {
  gpuTex: any;
  view: any;
  bindGroupNearest: any;
  bindGroupLinear: any;
}

export class WebGPUBackend implements DisplayBackend {
  public readonly kind = 'webgpu' as const;
  public readonly canvas: HTMLCanvasElement;
  public readonly gl = null;
  public readonly sharedViewsSupported = true;

  private gpuCtx: any = null;
  private device: any = null;
  private adapter: any = null;
  private preferredFormat = 'bgra8unorm';
  private pipeline: any = null;
  private bindGroupLayout: any = null;
  private samplerNearest: any = null;
  private samplerLinear: any = null;
  private uniformBuffer: any = null;
  private uniformStride = 256;
  private maxDrawsPerFrame = 256;
  private drawIndex = 0;
  private uniformData = new ArrayBuffer(48);
  private uniformF32 = new Float32Array(this.uniformData);
  private uniformU32 = new Uint32Array(this.uniformData);

  private encoder: any = null;
  private pass: any = null;
  private scratch: Uint8Array | null = null;
  private wallpaperTex: DisplayTextureHandle | null = null;
  private wallpaperSerial = -1;
  private nextTexId = 1;
  private deviceLostCount = 0;
  private onDeviceLostCb: ((reason: string) => void) | null = null;

  public timestampQuerySupported = false;
  private querySet: any = null;
  private queryResolveBuf: any = null;
  private queryReadBuf: any = null;
  private lastGpuPassNs: number | null = null;
  private queryInFlight = false;

  private computePipeline: any = null;
  private initTimeMs = 0;

  constructor(onDeviceLost?: (reason: string) => void) {
    this.onDeviceLostCb = onDeviceLost ?? null;
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'display-canvas';
    this.canvas.style.cssText =
      'position: absolute; left: 0; top: 0; display: none; pointer-events: none; background: #1d2b36;';
  }

  public getInitTimeMs(): number {
    return this.initTimeMs;
  }

  public getLastGpuPassMs(): number | null {
    return this.lastGpuPassNs !== null ? Number((this.lastGpuPassNs / 1e6).toFixed(4)) : null;
  }

  public getDeviceLostCount(): number {
    return this.deviceLostCount;
  }

  public async init(stage: HTMLElement): Promise<boolean> {
    const t0 = performance.now();
    if (!window.isSecureContext || !(navigator as any).gpu) return false;
    const gpu = (navigator as any).gpu;
    this.adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!this.adapter || this.adapter.isFallbackAdapter) return false;

    this.timestampQuerySupported = Boolean(this.adapter.features?.has?.('timestamp-query'));
    const requiredFeatures: string[] = [];
    if (this.timestampQuerySupported) requiredFeatures.push('timestamp-query');

    this.device = await this.adapter.requestDevice({ requiredFeatures });
    if (!this.device) return false;

    this.device.lost.then((info: any) => {
      this.deviceLostCount++;
      this.onDeviceLostCb?.(info?.message || info?.reason || 'WebGPU device lost');
    });

    this.preferredFormat = gpu.getPreferredCanvasFormat ? gpu.getPreferredCanvasFormat() : 'bgra8unorm';
    this.gpuCtx = this.canvas.getContext('webgpu');
    if (!this.gpuCtx) return false;

    if (!this.canvas.parentElement) {
      stage.appendChild(this.canvas);
    }

    this.gpuCtx.configure({
      device: this.device,
      format: this.preferredFormat,
      alphaMode: 'opaque',
      usage: (globalThis as any).GPUTextureUsage?.RENDER_ATTACHMENT | (globalThis as any).GPUTextureUsage?.COPY_SRC || 0x11,
    });

    this.bindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        {
          binding: 0,
          visibility: 0x1 | 0x2, // VERTEX | FRAGMENT
          buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 48 },
        },
        { binding: 1, visibility: 0x2, sampler: { type: 'filtering' } },
        { binding: 2, visibility: 0x2, texture: { sampleType: 'float' } },
      ],
    });

    const shaderModule = this.device.createShaderModule({ code: COMPOSITOR_WGSL });
    this.pipeline = this.device.createRenderPipeline({
      layout: this.device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] }),
      vertex: { module: shaderModule, entryPoint: 'vs_main' },
      fragment: {
        module: shaderModule,
        entryPoint: 'fs_main',
        targets: [
          {
            format: this.preferredFormat,
            blend: {
              color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
              alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
            },
          },
        ],
      },
      primitive: { topology: 'triangle-strip' },
    });

    this.samplerNearest = this.device.createSampler({
      minFilter: 'nearest',
      magFilter: 'nearest',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });
    this.samplerLinear = this.device.createSampler({
      minFilter: 'linear',
      magFilter: 'linear',
      addressModeU: 'clamp-to-edge',
      addressModeV: 'clamp-to-edge',
    });

    this.uniformBuffer = this.device.createBuffer({
      size: this.uniformStride * this.maxDrawsPerFrame,
      usage: 0x40 | 0x8, // UNIFORM | COPY_DST
    });

    if (this.timestampQuerySupported) {
      try {
        this.querySet = this.device.createQuerySet({ type: 'timestamp', count: 2 });
        this.queryResolveBuf = this.device.createBuffer({ size: 16, usage: 0x200 | 0x4 }); // QUERY_RESOLVE | COPY_SRC
        this.queryReadBuf = this.device.createBuffer({ size: 16, usage: 0x8 | 0x1 }); // COPY_DST | MAP_READ
      } catch {
        this.timestampQuerySupported = false;
      }
    }

    this.initTimeMs = Number((performance.now() - t0).toFixed(2));
    return true;
  }

  public resize(w: number, h: number, scale: number, cssW: number, cssH: number): void {
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
  }

  private buildWrap(gpuTex: any): GpuTexWrap {
    const view = gpuTex.createView();
    const mkGroup = (samp: any) =>
      this.device.createBindGroup({
        layout: this.bindGroupLayout,
        entries: [
          { binding: 0, resource: { buffer: this.uniformBuffer, offset: 0, size: 48 } },
          { binding: 1, resource: samp },
          { binding: 2, resource: view },
        ],
      });
    return {
      gpuTex,
      view,
      bindGroupNearest: mkGroup(this.samplerNearest),
      bindGroupLinear: mkGroup(this.samplerLinear),
    };
  }

  public createTexture(w: number, h: number): DisplayTextureHandle {
    const gpuTex = this.device.createTexture({
      size: [Math.max(1, w), Math.max(1, h), 1],
      format: 'rgba8unorm',
      usage: 0x4 | 0x2 | 0x10, // TEXTURE_BINDING | COPY_DST | RENDER_ATTACHMENT
    });
    return {
      id: this.nextTexId++,
      w: Math.max(1, w),
      h: Math.max(1, h),
      nearest: true,
      native: this.buildWrap(gpuTex),
    };
  }

  public setFilter(tex: DisplayTextureHandle, nearest: boolean): void {
    tex.nearest = nearest;
  }

  public resizeTexture(tex: DisplayTextureHandle, w: number, h: number): void {
    const nw = Math.max(1, w);
    const nh = Math.max(1, h);
    if (tex.w === nw && tex.h === nh) return;
    const old = tex.native as GpuTexWrap;
    try {
      old.gpuTex?.destroy?.();
    } catch {}
    const gpuTex = this.device.createTexture({
      size: [nw, nh, 1],
      format: 'rgba8unorm',
      usage: 0x4 | 0x2 | 0x10,
    });
    tex.w = nw;
    tex.h = nh;
    tex.native = this.buildWrap(gpuTex);
  }

  public uploadRect(
    tex: DisplayTextureHandle,
    buffer: ArrayBufferLike,
    address: number,
    stride: number,
    x: number,
    y: number,
    w: number,
    h: number,
    srcView?: Uint8Array | null
  ): number {
    const bytes = stride * (y + h);
    if (address + bytes > buffer.byteLength) return 0;
    const wrap = tex.native as GpuTexWrap;
    const rowBytes = w * 4;
    const isShared = typeof SharedArrayBuffer !== 'undefined' && buffer instanceof SharedArrayBuffer;

    if (!isShared && srcView && srcView.byteLength >= bytes) {
      this.device.queue.writeTexture(
        { texture: wrap.gpuTex, origin: { x, y, z: 0 } },
        srcView,
        { offset: y * stride + x * 4, bytesPerRow: stride, rowsPerImage: h },
        { width: w, height: h, depthOrArrayLayers: 1 }
      );
      return w * h * 4;
    }

    // Copy out of SharedArrayBuffer (queue.writeTexture requires non-shared ArrayBufferView in WebGPU spec)
    const need = rowBytes * h;
    if (!this.scratch || this.scratch.length < need) {
      this.scratch = new Uint8Array(Math.max(need, 1 << 20));
    }
    const src = srcView && srcView.byteLength >= bytes ? srcView : new Uint8Array(buffer, address, bytes);
    if (x === 0 && rowBytes === stride) {
      this.scratch.set(src.subarray(y * stride, y * stride + need));
    } else {
      let srcOff = y * stride + x * 4;
      let dstOff = 0;
      for (let row = 0; row < h; row++) {
        this.scratch.set(src.subarray(srcOff, srcOff + rowBytes), dstOff);
        srcOff += stride;
        dstOff += rowBytes;
      }
    }
    this.device.queue.writeTexture(
      { texture: wrap.gpuTex, origin: { x, y, z: 0 } },
      this.scratch,
      { offset: 0, bytesPerRow: rowBytes, rowsPerImage: h },
      { width: w, height: h, depthOrArrayLayers: 1 }
    );
    return need;
  }

  public importBitmap(
    tex: DisplayTextureHandle | null,
    bitmap: ImageBitmap,
    w: number,
    h: number
  ): DisplayTextureHandle {
    const target = tex ?? this.createTexture(w, h);
    if (target.w !== w || target.h !== h) {
      this.resizeTexture(target, w, h);
    }
    const wrap = target.native as GpuTexWrap;
    this.device.queue.copyExternalImageToTexture(
      { source: bitmap },
      { texture: wrap.gpuTex },
      [w, h]
    );
    return target;
  }

  public deleteTexture(tex: DisplayTextureHandle | null | undefined): void {
    if (!tex) return;
    const wrap = tex.native as GpuTexWrap | undefined;
    try {
      wrap?.gpuTex?.destroy?.();
    } catch {}
  }

  public beginScene(clearBg: boolean, _screenW: number, _screenH: number): void {
    this.drawIndex = 0;
    this.encoder = this.device.createCommandEncoder();
    const currentTex = this.gpuCtx.getCurrentTexture();
    const colorAttachment: any = {
      view: currentTex.createView(),
      clearValue: { r: 0.11, g: 0.17, b: 0.21, a: 1.0 },
      loadOp: clearBg ? 'clear' : 'load',
      storeOp: 'store',
    };
    const desc: any = { colorAttachments: [colorAttachment] };
    if (this.timestampQuerySupported && this.querySet && !this.queryInFlight) {
      desc.timestampWrites = {
        querySet: this.querySet,
        beginningOfPassWriteIndex: 0,
        endOfPassWriteIndex: 1,
      };
    }
    this.pass = this.encoder.beginRenderPass(desc);
    this.pass.setPipeline(this.pipeline);
  }

  public drawWallpaper(
    source: CanvasImageSource | null,
    serial: number,
    fill: number,
    srcW: number,
    srcH: number,
    screenW: number,
    screenH: number
  ): void {
    if (!source || !srcW || !srcH) return;
    if (!this.wallpaperTex || this.wallpaperSerial !== serial) {
      this.wallpaperSerial = serial;
      if (!this.wallpaperTex) {
        this.wallpaperTex = this.createTexture(srcW, srcH);
        this.setFilter(this.wallpaperTex, false);
      } else {
        this.resizeTexture(this.wallpaperTex, srcW, srcH);
      }
      const wrap = this.wallpaperTex.native as GpuTexWrap;
      this.device.queue.copyExternalImageToTexture(
        { source },
        { texture: wrap.gpuTex },
        [srcW, srcH]
      );
    }
    const W = screenW;
    const H = screenH;
    let dx = 0, dy = 0, dw = W, dh = H;
    if (fill === 1 || fill === 2) {
      const k = fill === 1 ? Math.min(W / srcW, H / srcH) : Math.max(W / srcW, H / srcH);
      dw = srcW * k;
      dh = srcH * k;
      dx = (W - dw) / 2;
      dy = (H - dh) / 2;
    }
    this.drawQuad(this.wallpaperTex, dx, dy, dw, dh, false, false, true, 1.0, W, H);
  }

  public drawQuad(
    tex: DisplayTextureHandle,
    x: number,
    y: number,
    w: number,
    h: number,
    swizzle: boolean,
    flip: boolean,
    opaque: boolean,
    fade: number,
    screenW?: number,
    screenH?: number
  ): void {
    if (!this.pass || this.drawIndex >= this.maxDrawsPerFrame) return;
    const offset = this.drawIndex * this.uniformStride;
    this.drawIndex++;
    this.uniformF32[0] = x;
    this.uniformF32[1] = y;
    this.uniformF32[2] = w;
    this.uniformF32[3] = h;
    this.uniformF32[4] = screenW ?? (this.canvas.width || 1024);
    this.uniformF32[5] = screenH ?? (this.canvas.height || 768);
    this.uniformU32[6] = swizzle ? 1 : 0;
    this.uniformU32[7] = flip ? 1 : 0;
    this.uniformU32[8] = opaque ? 1 : 0;
    this.uniformF32[9] = fade;
    this.device.queue.writeBuffer(this.uniformBuffer, offset, this.uniformData);

    const wrap = tex.native as GpuTexWrap;
    this.pass.setBindGroup(0, tex.nearest ? wrap.bindGroupNearest : wrap.bindGroupLinear, [offset]);
    this.pass.draw(4, 1, 0, 0);
  }

  public endScene(): void {
    if (!this.pass || !this.encoder) return;
    this.pass.end();
    this.pass = null;
    const captureTimestamps = this.timestampQuerySupported && this.querySet && !this.queryInFlight;
    if (captureTimestamps) {
      this.encoder.resolveQuerySet(this.querySet, 0, 2, this.queryResolveBuf, 0);
      this.encoder.copyBufferToBuffer(this.queryResolveBuf, 0, this.queryReadBuf, 0, 16);
      this.queryInFlight = true;
    }
    this.device.queue.submit([this.encoder.finish()]);
    this.encoder = null;

    if (captureTimestamps) {
      this.queryReadBuf
        .mapAsync(0x1)
        .then(() => {
          const range = new BigUint64Array(this.queryReadBuf.getMappedRange());
          const delta = Number(range[1] - range[0]);
          if (Number.isFinite(delta) && delta >= 0) this.lastGpuPassNs = delta;
          this.queryReadBuf.unmap();
          this.queryInFlight = false;
        })
        .catch(() => {
          this.queryInFlight = false;
        });
    }
  }

  /**
   * Stage 5 Compute Experiment: BGRA -> RGBA pixel swizzle compute pass
   */
  public async runComputeSwizzleBenchmark(width: number, height: number): Promise<{
    cpuUploadMs: number;
    gpuComputeMs: number;
    totalMs: number;
  }> {
    if (!this.computePipeline) {
      const mod = this.device.createShaderModule({ code: COMPUTE_BGRA_WGSL });
      this.computePipeline = this.device.createComputePipeline({
        layout: 'auto',
        compute: { module: mod, entryPoint: 'main' },
      });
    }
    const pixelCount = width * height;
    const byteSize = pixelCount * 4;
    const src = new Uint32Array(pixelCount);
    src.fill(0xff112233);

    const t0 = performance.now();
    const paramBuf = this.device.createBuffer({ size: 16, usage: 0x40 | 0x8 });
    this.device.queue.writeBuffer(paramBuf, 0, new Uint32Array([pixelCount, 1, 0, 0]));
    const srcBuf = this.device.createBuffer({ size: byteSize, usage: 0x80 | 0x8 });
    const dstBuf = this.device.createBuffer({ size: byteSize, usage: 0x80 | 0x4 });
    this.device.queue.writeBuffer(srcBuf, 0, src);
    const cpuUploadMs = performance.now() - t0;

    const bg = this.device.createBindGroup({
      layout: this.computePipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: paramBuf } },
        { binding: 1, resource: { buffer: srcBuf } },
        { binding: 2, resource: { buffer: dstBuf } },
      ],
    });

    const t1 = performance.now();
    const enc = this.device.createCommandEncoder();
    const cp = enc.beginComputePass();
    cp.setPipeline(this.computePipeline);
    cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(Math.ceil(pixelCount / 256));
    cp.end();
    this.device.queue.submit([enc.finish()]);
    await this.device.queue.onSubmittedWorkDone();
    const gpuComputeMs = performance.now() - t1;

    paramBuf.destroy();
    srcBuf.destroy();
    dstBuf.destroy();

    return {
      cpuUploadMs: Number(cpuUploadMs.toFixed(3)),
      gpuComputeMs: Number(gpuComputeMs.toFixed(3)),
      totalMs: Number((cpuUploadMs + gpuComputeMs).toFixed(3)),
    };
  }

  public shot(): string {
    return this.canvas.toDataURL('image/png');
  }

  public destroy(): void {
    this.deleteTexture(this.wallpaperTex);
    this.wallpaperTex = null;
    try {
      this.uniformBuffer?.destroy?.();
      this.queryResolveBuf?.destroy?.();
      this.queryReadBuf?.destroy?.();
      this.querySet?.destroy?.();
      this.device?.destroy?.();
    } catch {}
    this.canvas.remove();
  }
}
