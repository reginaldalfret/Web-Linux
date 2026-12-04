/**
 * Stage 3 — WebGL2 Desktop Composition Backend
 */

import type { DisplayBackend, DisplayTextureHandle } from './GraphicsCapabilities';

const VERTEX_SHADER = `#version 300 es
in vec2 corner;
uniform vec4 rect;
uniform vec2 screen;
uniform int flip;
out vec2 uv;
void main() {
  vec2 pixel = rect.xy + corner * rect.zw;
  vec2 ndc = (pixel / screen) * 2.0 - 1.0;
  gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  uv = vec2(corner.x, flip != 0 ? 1.0 - corner.y : corner.y);
}`;

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 uv;
uniform sampler2D image;
uniform int swizzle;
uniform int opaque;
uniform float fade;
out vec4 color;
void main() {
  vec4 c = texture(image, uv);
  if (swizzle != 0) c = c.bgra;
  if (opaque != 0) c.a = 1.0;
  color = c * fade;
}`;

export class WebGL2Backend implements DisplayBackend {
  public readonly kind = 'webgl2' as const;
  public readonly canvas: HTMLCanvasElement;
  public gl: WebGL2RenderingContext | null = null;
  public sharedViewsSupported = true;

  private program: WebGLProgram | null = null;
  private vao: WebGLVertexArrayObject | null = null;
  private uniforms: Record<string, WebGLUniformLocation | null> = {};
  private scratch: Uint8Array | null = null;
  private lastUnpackRow = -1;
  private lastUnpackSkipX = -1;
  private lastUnpackSkipY = -1;
  private lastUniformW = -1;
  private lastUniformH = -1;
  private lastSwizzle = -1;
  private lastFlip = -1;
  private lastOpaque = -1;
  private wallpaperTex: DisplayTextureHandle | null = null;
  private wallpaperSerial = -1;
  private nextTexId = 1;
  private deviceLostCount = 0;
  private initTimeMs = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'display-canvas';
    this.canvas.style.cssText =
      'position: absolute; left: 0; top: 0; display: none; pointer-events: none; background: #1d2b36;';
  }

  public getInitTimeMs(): number {
    return this.initTimeMs;
  }

  public getDeviceLostCount(): number {
    return this.deviceLostCount;
  }

  public async init(stage: HTMLElement): Promise<boolean> {
    const t0 = performance.now();
    this.canvas.addEventListener('webglcontextlost', () => {
      this.deviceLostCount++;
    });
    this.gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    if (!this.gl) return false;
    if (!this.canvas.parentElement) stage.appendChild(this.canvas);

    const gl = this.gl;
    const compile = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(s) || 'shader compile failed');
      }
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX_SHADER));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT_SHADER));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'program link failed');
    }
    this.program = prog;
    gl.useProgram(prog);

    for (const k of ['rect', 'screen', 'image', 'swizzle', 'opaque', 'fade', 'flip']) {
      this.uniforms[k] = gl.getUniformLocation(prog, k);
    }
    gl.uniform1f(this.uniforms.fade, 1);
    gl.uniform1i(this.uniforms.image, 0);

    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'corner');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    this.initTimeMs = Number((performance.now() - t0).toFixed(2));
    return true;
  }

  public resize(w: number, h: number, scale: number, cssW: number, cssH: number): void {
    if (!this.gl) return;
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
      this.gl.viewport(0, 0, pw, ph);
    }
    if (this.lastUniformW !== w || this.lastUniformH !== h) {
      this.lastUniformW = w;
      this.lastUniformH = h;
      this.gl.uniform2f(this.uniforms.screen, w, h);
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
  }

  public createTexture(w: number, h: number): DisplayTextureHandle {
    const gl = this.gl!;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Math.max(1, w), Math.max(1, h), 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    return { id: this.nextTexId++, w: Math.max(1, w), h: Math.max(1, h), nearest: true, native: tex };
  }

  public setFilter(tex: DisplayTextureHandle, nearest: boolean): void {
    if (!this.gl || tex.nearest === nearest) return;
    tex.nearest = nearest;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex.native as WebGLTexture);
    const f = nearest ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, f);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, f);
  }

  public resizeTexture(tex: DisplayTextureHandle, w: number, h: number): void {
    if (!this.gl || (tex.w === w && tex.h === h)) return;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex.native as WebGLTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    tex.w = w;
    tex.h = h;
  }

  private setUnpack(rowLen: number, skipX: number, skipY: number): void {
    const gl = this.gl!;
    if (this.lastUnpackRow !== rowLen) {
      gl.pixelStorei(gl.UNPACK_ROW_LENGTH, rowLen);
      this.lastUnpackRow = rowLen;
    }
    if (this.lastUnpackSkipX !== skipX) {
      gl.pixelStorei(gl.UNPACK_SKIP_PIXELS, skipX);
      this.lastUnpackSkipX = skipX;
    }
    if (this.lastUnpackSkipY !== skipY) {
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, skipY);
      this.lastUnpackSkipY = skipY;
    }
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
    if (!this.gl || address + bytes > buffer.byteLength) return 0;
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex.native as WebGLTexture);
    if (this.sharedViewsSupported) {
      try {
        this.setUnpack(stride >> 2, x, y);
        const view = srcView && srcView.byteLength >= bytes ? srcView : new Uint8Array(buffer, address, bytes);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, view, 0);
        return w * h * 4;
      } catch {
        this.sharedViewsSupported = false;
      }
    }
    const need = w * h * 4;
    if (!this.scratch || this.scratch.length < need) {
      this.scratch = new Uint8Array(Math.max(need, 1 << 20));
    }
    const src = srcView && srcView.byteLength >= bytes ? srcView : new Uint8Array(buffer, address, bytes);
    const rowBytes = w * 4;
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
    this.setUnpack(0, 0, 0);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.scratch, 0);
    return need;
  }

  public importBitmap(
    tex: DisplayTextureHandle | null,
    bitmap: ImageBitmap,
    w: number,
    h: number
  ): DisplayTextureHandle {
    const gl = this.gl!;
    const target = tex ?? this.createTexture(w, h);
    gl.bindTexture(gl.TEXTURE_2D, target.native as WebGLTexture);
    this.setUnpack(0, 0, 0);
    if (target.w === w && target.h === h) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bitmap);
      target.w = w;
      target.h = h;
    }
    return target;
  }

  public deleteTexture(tex: DisplayTextureHandle | null | undefined): void {
    if (!this.gl || !tex?.native) return;
    this.gl.deleteTexture(tex.native as WebGLTexture);
  }

  public beginScene(clearBg: boolean, screenW: number, screenH: number): void {
    const gl = this.gl!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.program);
    gl.bindVertexArray(this.vao);
    if (this.lastUniformW !== screenW || this.lastUniformH !== screenH) {
      this.lastUniformW = screenW;
      this.lastUniformH = screenH;
      gl.uniform2f(this.uniforms.screen, screenW, screenH);
    }
    if (clearBg) {
      gl.clearColor(0.11, 0.17, 0.21, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    this.lastSwizzle = -1;
    this.lastFlip = -1;
    this.lastOpaque = -1;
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
    if (!this.gl || !source || !srcW || !srcH) return;
    const gl = this.gl;
    if (!this.wallpaperTex || this.wallpaperSerial !== serial) {
      this.wallpaperSerial = serial;
      if (!this.wallpaperTex) {
        this.wallpaperTex = this.createTexture(srcW, srcH);
        this.setFilter(this.wallpaperTex, false);
      }
      gl.bindTexture(gl.TEXTURE_2D, this.wallpaperTex.native as WebGLTexture);
      this.setUnpack(0, 0, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source as TexImageSource);
      this.wallpaperTex.w = srcW;
      this.wallpaperTex.h = srcH;
    }
    let dx = 0, dy = 0, dw = screenW, dh = screenH;
    if (fill === 1 || fill === 2) {
      const k = fill === 1 ? Math.min(screenW / srcW, screenH / srcH) : Math.max(screenW / srcW, screenH / srcH);
      dw = srcW * k;
      dh = srcH * k;
      dx = (screenW - dw) / 2;
      dy = (screenH - dh) / 2;
    }
    this.drawQuad(this.wallpaperTex, dx, dy, dw, dh, false, false, true, 1.0);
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
    fade: number
  ): void {
    const gl = this.gl!;
    gl.bindTexture(gl.TEXTURE_2D, tex.native as WebGLTexture);
    const sw = swizzle ? 1 : 0;
    const fl = flip ? 1 : 0;
    const op = opaque ? 1 : 0;
    if (this.lastSwizzle !== sw) {
      this.lastSwizzle = sw;
      gl.uniform1i(this.uniforms.swizzle, sw);
    }
    if (this.lastFlip !== fl) {
      this.lastFlip = fl;
      gl.uniform1i(this.uniforms.flip, fl);
    }
    if (this.lastOpaque !== op) {
      this.lastOpaque = op;
      gl.uniform1i(this.uniforms.opaque, op);
    }
    gl.uniform1f(this.uniforms.fade, fade);
    gl.uniform4f(this.uniforms.rect, x, y, w, h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (fade !== 1) gl.uniform1f(this.uniforms.fade, 1);
  }

  public endScene(): void {
    // WebGL2 flushes automatically on frame completion
  }

  public shot(): string {
    return this.canvas.toDataURL('image/png');
  }

  public destroy(): void {
    this.deleteTexture(this.wallpaperTex);
    this.wallpaperTex = null;
    try {
      this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {}
    this.gl = null;
    this.canvas.remove();
  }
}
