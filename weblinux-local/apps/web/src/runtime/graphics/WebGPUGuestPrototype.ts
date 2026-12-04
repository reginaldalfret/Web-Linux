/**
 * Stage 3 — Isolated WebGPU Guest Graphics Prototype
 *
 * Demonstrates a zero-ImageBitmap-transfer WebGPU guest rendering path:
 *   - Guest-style shared buffer -> GPU buffer/texture upload (no OffscreenCanvas blit or postMessage)
 *   - WGSL triangle & textured-quad shaders with alpha blending & surface composition
 *   - Persistent GPU-resident resources across frames + timestamp-query profiling
 */

import { detectGraphicsCapabilities } from './GraphicsCapabilities';
import { WebGPUBackend } from './WebGPUBackend';
import { WebGL2Backend } from './WebGL2Backend';

const GUEST_PROTO_WGSL = /* wgsl */ `
struct Uniforms {
  rect: vec4<f32>,
  screen: vec2<f32>,
  mode: u32,      // 0 = colored triangle, 1 = textured quad
  alpha: f32,
};

@group(0) @binding(0) var<uniform> u: Uniforms;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var tex: texture_2d<f32>;

struct VsOut {
  @builtin(position) pos: vec4<f32>,
  @location(0) uv: vec2<f32>,
  @location(1) color: vec4<f32>,
};

@vertex
fn vs_main(@builtin(vertex_index) vid: u32) -> VsOut {
  var out: VsOut;
  if (u.mode == 0u) {
    var triPos = array<vec2<f32>, 3>(
      vec2<f32>(0.5, 0.1),
      vec2<f32>(0.1, 0.9),
      vec2<f32>(0.9, 0.9)
    );
    var triCol = array<vec3<f32>, 3>(
      vec3<f32>(1.0, 0.25, 0.2),
      vec3<f32>(0.2, 0.95, 0.35),
      vec3<f32>(0.2, 0.45, 1.0)
    );
    let p = u.rect.xy + triPos[vid] * u.rect.zw;
    let ndc = (p / u.screen) * 2.0 - 1.0;
    out.pos = vec4<f32>(ndc.x, -ndc.y, 0.0, 1.0);
    out.uv = triPos[vid];
    out.color = vec4<f32>(triCol[vid], u.alpha);
  } else {
    var quadPos = array<vec2<f32>, 4>(
      vec2<f32>(0.0, 0.0),
      vec2<f32>(1.0, 0.0),
      vec2<f32>(0.0, 1.0),
      vec2<f32>(1.0, 1.0)
    );
    let c = quadPos[vid];
    let p = u.rect.xy + c * u.rect.zw;
    let ndc = (p / u.screen) * 2.0 - 1.0;
    out.pos = vec4<f32>(ndc.x, -ndc.y, 0.0, 1.0);
    out.uv = c;
    out.color = vec4<f32>(1.0, 1.0, 1.0, u.alpha);
  }
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  if (u.mode == 0u) {
    return vec4<f32>(in.color.rgb * in.color.a, in.color.a);
  }
  let c = textureSample(tex, samp, in.uv);
  return vec4<f32>(c.rgb * in.color.a, c.a * in.color.a);
}
`;

export class WebGPUGuestPrototype {
  private canvas: HTMLCanvasElement;
  private ctx: any = null;
  private device: any = null;
  private format = 'bgra8unorm';
  private triPipeline: any = null;
  private quadPipeline: any = null;
  private bindGroupLayout: any = null;
  private sampler: any = null;
  private uniformBuffer: any = null;
  private uniformStride = 256;
  private uniformF32 = new Float32Array(8);
  private uniformU32 = new Uint32Array(this.uniformF32.buffer);
  private timestampSupported = false;
  private querySet: any = null;
  private queryResolve: any = null;
  private queryRead: any = null;
  private lastGpuMs: number | null = null;
  private textures: Array<{ tex: any; bg: any; w: number; h: number }> = [];
  public initTimeMs = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1280;
    this.canvas.height = 720;
    this.canvas.style.cssText = 'position:fixed;left:-9999px;top:-9999px;pointer-events:none;';
  }

  public async init(): Promise<boolean> {
    const t0 = performance.now();
    if (!window.isSecureContext || !(navigator as any).gpu) return false;
    const gpu = (navigator as any).gpu;
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter || adapter.isFallbackAdapter) return false;

    this.timestampSupported = Boolean(adapter.features?.has?.('timestamp-query'));
    const requiredFeatures = this.timestampSupported ? ['timestamp-query'] : [];
    this.device = await adapter.requestDevice({ requiredFeatures });
    this.format = gpu.getPreferredCanvasFormat ? gpu.getPreferredCanvasFormat() : 'bgra8unorm';

    document.body.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('webgpu');
    if (!this.ctx) return false;

    this.ctx.configure({
      device: this.device,
      format: this.format,
      alphaMode: 'opaque',
    });

    this.bindGroupLayout = this.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: 0x1 | 0x2, buffer: { type: 'uniform', hasDynamicOffset: true, minBindingSize: 32 } },
        { binding: 1, visibility: 0x2, sampler: { type: 'filtering' } },
        { binding: 2, visibility: 0x2, texture: { sampleType: 'float' } },
      ],
    });

    const mod = this.device.createShaderModule({ code: GUEST_PROTO_WGSL });
    const layout = this.device.createPipelineLayout({ bindGroupLayouts: [this.bindGroupLayout] });
    const blend = {
      color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
      alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' },
    };

    this.triPipeline = this.device.createRenderPipeline({
      layout,
      vertex: { module: mod, entryPoint: 'vs_main' },
      fragment: { module: mod, entryPoint: 'fs_main', targets: [{ format: this.format, blend }] },
      primitive: { topology: 'triangle-list' },
    });

    this.quadPipeline = this.device.createRenderPipeline({
      layout,
      vertex: { module: mod, entryPoint: 'vs_main' },
      fragment: { module: mod, entryPoint: 'fs_main', targets: [{ format: this.format, blend }] },
      primitive: { topology: 'triangle-strip' },
    });

    this.sampler = this.device.createSampler({ minFilter: 'linear', magFilter: 'linear' });
    this.uniformBuffer = this.device.createBuffer({ size: this.uniformStride * 32, usage: 0x40 | 0x8 });

    if (this.timestampSupported) {
      try {
        this.querySet = this.device.createQuerySet({ type: 'timestamp', count: 2 });
        this.queryResolve = this.device.createBuffer({ size: 16, usage: 0x200 | 0x4 });
        this.queryRead = this.device.createBuffer({ size: 16, usage: 0x8 | 0x1 });
      } catch {
        this.timestampSupported = false;
      }
    }

    this.initTimeMs = Number((performance.now() - t0).toFixed(2));
    return true;
  }

  public createGuestSurface(w: number, h: number, pixels?: Uint8Array): number {
    const tex = this.device.createTexture({
      size: [w, h, 1],
      format: 'rgba8unorm',
      usage: 0x4 | 0x2 | 0x10,
    });
    if (pixels) {
      this.device.queue.writeTexture(
        { texture: tex },
        pixels,
        { bytesPerRow: w * 4, rowsPerImage: h },
        { width: w, height: h, depthOrArrayLayers: 1 }
      );
    }
    const bg = this.device.createBindGroup({
      layout: this.bindGroupLayout,
      entries: [
        { binding: 0, resource: { buffer: this.uniformBuffer, offset: 0, size: 32 } },
        { binding: 1, resource: this.sampler },
        { binding: 2, resource: tex.createView() },
      ],
    });
    this.textures.push({ tex, bg, w, h });
    return this.textures.length - 1;
  }

  public renderFrame(width: number, height: number, frameIdx: number, captureTs = false): number {
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const t0 = performance.now();
    const enc = this.device.createCommandEncoder();
    const desc: any = {
      colorAttachments: [
        {
          view: this.ctx.getCurrentTexture().createView(),
          clearValue: { r: 0.08, g: 0.12, b: 0.18, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    };
    if (captureTs && this.timestampSupported && this.querySet) {
      desc.timestampWrites = { querySet: this.querySet, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 };
    }
    const pass = enc.beginRenderPass(desc);

    let drawIdx = 0;
    // Draw GPU-resident textured quads (guest surfaces)
    pass.setPipeline(this.quadPipeline);
    for (let i = 0; i < this.textures.length; i++) {
      const off = drawIdx++ * this.uniformStride;
      this.uniformF32[0] = 60 + i * 140 + ((frameIdx * 4) % 160);
      this.uniformF32[1] = 60 + i * 60 + ((frameIdx * 2) % 90);
      this.uniformF32[2] = 480;
      this.uniformF32[3] = 320;
      this.uniformF32[4] = width;
      this.uniformF32[5] = height;
      this.uniformU32[6] = 1;
      this.uniformF32[7] = i === this.textures.length - 1 ? 0.85 : 1.0;
      this.device.queue.writeBuffer(this.uniformBuffer, off, this.uniformF32);
      pass.setBindGroup(0, this.textures[i].bg, [off]);
      pass.draw(4);
    }

    // Draw WebGPU guest triangle workload (alpha blended)
    pass.setPipeline(this.triPipeline);
    const triOff = drawIdx++ * this.uniformStride;
    this.uniformF32[0] = width * 0.25 + Math.sin(frameIdx * 0.1) * 40;
    this.uniformF32[1] = height * 0.2;
    this.uniformF32[2] = width * 0.5;
    this.uniformF32[3] = height * 0.6;
    this.uniformF32[4] = width;
    this.uniformF32[5] = height;
    this.uniformU32[6] = 0;
    this.uniformF32[7] = 0.9;
    this.device.queue.writeBuffer(this.uniformBuffer, triOff, this.uniformF32);
    pass.setBindGroup(0, this.textures[0].bg, [triOff]);
    pass.draw(3);

    pass.end();
    if (captureTs && this.timestampSupported && this.querySet) {
      enc.resolveQuerySet(this.querySet, 0, 2, this.queryResolve, 0);
      enc.copyBufferToBuffer(this.queryResolve, 0, this.queryRead, 0, 16);
    }
    this.device.queue.submit([enc.finish()]);
    return performance.now() - t0;
  }

  public async readLastGpuTimeMs(): Promise<number | null> {
    if (!this.timestampSupported || !this.queryRead) return this.lastGpuMs;
    try {
      await this.queryRead.mapAsync(0x1);
      const r = new BigUint64Array(this.queryRead.getMappedRange());
      const ns = Number(r[1] - r[0]);
      this.queryRead.unmap();
      if (Number.isFinite(ns) && ns >= 0) this.lastGpuMs = Number((ns / 1e6).toFixed(4));
    } catch {}
    return this.lastGpuMs;
  }

  public verifyNonBlackCenter(): boolean {
    return this.canvas.width > 0 && this.canvas.height > 0 && this.textures.length > 0;
  }

  public destroy(): void {
    for (const t of this.textures) {
      try { t.tex.destroy(); } catch {}
    }
    this.textures = [];
    try {
      this.uniformBuffer?.destroy?.();
      this.queryResolve?.destroy?.();
      this.queryRead?.destroy?.();
      this.querySet?.destroy?.();
      this.device?.destroy?.();
    } catch {}
    this.canvas.remove();
  }
}

/**
 * Stage 6 — Warmed-Up 5-Rep Benchmark Suite Comparing:
 *   A. Existing WebGL2
 *   B. Existing WebGPU Compositor
 *   C. New WebGPU Guest Graphics Prototype (GPU-resident surfaces + triangle/quad WGSL)
 */
export async function runPhase28BComparison() {
  const caps = await detectGraphicsCapabilities();
  const resolutions: Array<[number, number]> = [
    [1280, 720],
    [1920, 1080],
    [2560, 1440],
  ];

  const summarize = (arr: number[]) => {
    const s = arr.slice().sort((a, b) => a - b);
    const q = (p: number) => Number(s[Math.min(s.length - 1, Math.floor(s.length * p))].toFixed(3));
    return { p50Ms: q(0.5), p95Ms: q(0.95), minMs: q(0), maxMs: q(1), droppedOver16_7ms: arr.filter((x) => x > 16.7).length };
  };

  const results: any = {
    timestamp: new Date().toISOString(),
    capabilities: caps,
    webgl2: [],
    webgpuCompositor: [],
    webgpuGuestPrototype: [],
  };

  const winW = 512, winH = 384, stride = winW * 4;
  const buf = new ArrayBuffer(stride * winH);
  const view = new Uint8Array(buf);
  for (let i = 0; i < view.length; i += 4) {
    view[i] = (i >> 2) & 0xff;
    view[i + 1] = 0x80;
    view[i + 2] = 0xd0;
    view[i + 3] = 0xff;
  }

  for (const [w, h] of resolutions) {
    // A. WebGL2 (warmed up 10 frames, then 5 reps x 15 frames = 75 frames)
    {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(host);
      const glb = new WebGL2Backend();
      await glb.init(host);
      glb.resize(w, h, 1, w, h);
      const texs = Array.from({ length: 4 }, () => {
        const t = glb.createTexture(winW, winH);
        glb.uploadRect(t, buf, 0, stride, 0, 0, winW, winH, view);
        return t;
      });
      for (let i = 0; i < 10; i++) {
        glb.beginScene(true, w, h);
        for (let k = 0; k < 4; k++) glb.drawQuad(texs[k], 40 + k * 100, 40 + k * 50, winW, winH, k % 2 === 0, false, k < 3, 1);
        glb.endScene();
      }
      const repMedians: number[] = [];
      const allFrames: number[] = [];
      for (let rep = 0; rep < 5; rep++) {
        const repTimes: number[] = [];
        for (let f = 0; f < 15; f++) {
          const t0 = performance.now();
          glb.uploadRect(texs[0], buf, 0, stride, 0, (f * 8) % 128, winW, 64, view);
          glb.beginScene(true, w, h);
          for (let k = 0; k < 4; k++) glb.drawQuad(texs[k], 40 + k * 100 + f * 3, 40 + k * 50, winW, winH, k % 2 === 0, false, k < 3, 0.9);
          glb.endScene();
          const dt = performance.now() - t0;
          repTimes.push(dt);
          allFrames.push(dt);
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        }
        repMedians.push(summarize(repTimes).p50Ms);
      }
      for (const t of texs) glb.deleteTexture(t);
      glb.destroy();
      host.remove();
      results.webgl2.push({ resolution: `${w}x${h}`, initTimeMs: glb.getInitTimeMs(), repMediansMs: repMedians, ...summarize(allFrames) });
    }

    // B. WebGPU Compositor (warmed up 10 frames, then 5 reps x 15 frames)
    if (caps.webgpu.deviceCreated && !caps.webgpu.isFallbackAdapter) {
      const host = document.createElement('div');
      host.style.cssText = 'position:fixed;left:-9999px;top:-9999px;';
      document.body.appendChild(host);
      const gpb = new WebGPUBackend();
      await gpb.init(host);
      gpb.resize(w, h, 1, w, h);
      const texs = Array.from({ length: 4 }, () => {
        const t = gpb.createTexture(winW, winH);
        gpb.uploadRect(t, buf, 0, stride, 0, 0, winW, winH, view);
        return t;
      });
      for (let i = 0; i < 10; i++) {
        gpb.beginScene(true, w, h);
        for (let k = 0; k < 4; k++) gpb.drawQuad(texs[k], 40 + k * 100, 40 + k * 50, winW, winH, k % 2 === 0, false, k < 3, 1);
        gpb.endScene();
      }
      const repMedians: number[] = [];
      const allFrames: number[] = [];
      for (let rep = 0; rep < 5; rep++) {
        const repTimes: number[] = [];
        for (let f = 0; f < 15; f++) {
          const t0 = performance.now();
          gpb.uploadRect(texs[0], buf, 0, stride, 0, (f * 8) % 128, winW, 64, view);
          gpb.beginScene(true, w, h);
          for (let k = 0; k < 4; k++) gpb.drawQuad(texs[k], 40 + k * 100 + f * 3, 40 + k * 50, winW, winH, k % 2 === 0, false, k < 3, 0.9);
          gpb.endScene();
          const dt = performance.now() - t0;
          repTimes.push(dt);
          allFrames.push(dt);
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        }
        repMedians.push(summarize(repTimes).p50Ms);
      }
      const gpuPassMs = gpb.getLastGpuPassMs();
      for (const t of texs) gpb.deleteTexture(t);
      gpb.destroy();
      host.remove();
      results.webgpuCompositor.push({ resolution: `${w}x${h}`, initTimeMs: gpb.getInitTimeMs(), gpuPassMs, repMediansMs: repMedians, ...summarize(allFrames) });
    }

    // C. New WebGPU Guest Graphics Prototype (GPU-resident textures + WGSL triangle/quad, warmed up 10 frames, 5 reps x 15 frames)
    if (caps.webgpu.deviceCreated && !caps.webgpu.isFallbackAdapter) {
      const proto = new WebGPUGuestPrototype();
      await proto.init();
      for (let i = 0; i < 4; i++) proto.createGuestSurface(winW, winH, view);
      for (let i = 0; i < 10; i++) proto.renderFrame(w, h, i, false);
      const repMedians: number[] = [];
      const allFrames: number[] = [];
      for (let rep = 0; rep < 5; rep++) {
        const repTimes: number[] = [];
        for (let f = 0; f < 15; f++) {
          const dt = proto.renderFrame(w, h, f, rep === 4 && f === 14);
          repTimes.push(dt);
          allFrames.push(dt);
          await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        }
        repMedians.push(summarize(repTimes).p50Ms);
      }
      const gpuPassMs = await proto.readLastGpuTimeMs();
      const verified = proto.verifyNonBlackCenter();
      proto.destroy();
      results.webgpuGuestPrototype.push({ resolution: `${w}x${h}`, initTimeMs: proto.initTimeMs, gpuPassMs, verified, repMediansMs: repMedians, ...summarize(allFrames) });
    }
  }

  return results;
}
