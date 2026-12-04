/**
 * Stage 3 & 6 — Software 2D Canvas Fallback Backend
 */

import type { DisplayBackend, DisplayTextureHandle } from './GraphicsCapabilities';

interface SoftTex {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData | null;
}

export class SoftwareBackend implements DisplayBackend {
  public readonly kind = 'software' as const;
  public readonly canvas: HTMLCanvasElement;
  public readonly gl = null;
  public readonly sharedViewsSupported = false;

  private ctx: CanvasRenderingContext2D | null = null;
  private screenW = 1024;
  private screenH = 768;
  private scale = 1;
  private nextTexId = 1;
  private wallpaperSource: CanvasImageSource | null = null;
  private wallpaperW = 0;
  private wallpaperH = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.id = 'display-canvas';
    this.canvas.style.cssText =
      'position: absolute; left: 0; top: 0; display: none; pointer-events: none; background: #1d2b36;';
  }

  public getDeviceLostCount(): number {
    return 0;
  }

  public async init(stage: HTMLElement): Promise<boolean> {
    this.ctx = this.canvas.getContext('2d', { alpha: false });
    if (!this.ctx) return false;
    if (!this.canvas.parentElement) stage.appendChild(this.canvas);
    return true;
  }

  public resize(w: number, h: number, scale: number, cssW: number, cssH: number): void {
    this.screenW = w;
    this.screenH = h;
    this.scale = scale;
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));
    if (this.canvas.width !== pw || this.canvas.height !== ph) {
      this.canvas.width = pw;
      this.canvas.height = ph;
    }
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
  }

  public createTexture(w: number, h: number): DisplayTextureHandle {
    const c = document.createElement('canvas');
    c.width = Math.max(1, w);
    c.height = Math.max(1, h);
    const ctx = c.getContext('2d')!;
    const soft: SoftTex = { canvas: c, ctx, imageData: null };
    return { id: this.nextTexId++, w: c.width, h: c.height, nearest: true, native: soft };
  }

  public setFilter(tex: DisplayTextureHandle, nearest: boolean): void {
    tex.nearest = nearest;
  }

  public resizeTexture(tex: DisplayTextureHandle, w: number, h: number): void {
    const nw = Math.max(1, w);
    const nh = Math.max(1, h);
    if (tex.w === nw && tex.h === nh) return;
    const soft = tex.native as SoftTex;
    soft.canvas.width = nw;
    soft.canvas.height = nh;
    soft.imageData = null;
    tex.w = nw;
    tex.h = nh;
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
    const soft = tex.native as SoftTex;
    const img = soft.ctx.createImageData(w, h);
    const src = srcView && srcView.byteLength >= bytes ? srcView : new Uint8Array(buffer, address, bytes);
    const dst = img.data;
    const rowBytes = w * 4;
    let dstOff = 0;
    let srcOff = y * stride + x * 4;
    for (let row = 0; row < h; row++) {
      dst.set(src.subarray(srcOff, srcOff + rowBytes), dstOff);
      srcOff += stride;
      dstOff += rowBytes;
    }
    soft.ctx.putImageData(img, x, y);
    return w * h * 4;
  }

  public importBitmap(
    tex: DisplayTextureHandle | null,
    bitmap: ImageBitmap,
    w: number,
    h: number
  ): DisplayTextureHandle {
    const target = tex ?? this.createTexture(w, h);
    this.resizeTexture(target, w, h);
    const soft = target.native as SoftTex;
    soft.ctx.clearRect(0, 0, w, h);
    soft.ctx.drawImage(bitmap, 0, 0, w, h);
    return target;
  }

  public deleteTexture(_tex: DisplayTextureHandle | null | undefined): void {}

  public beginScene(clearBg: boolean, screenW: number, screenH: number): void {
    this.screenW = screenW;
    this.screenH = screenH;
    if (!this.ctx) return;
    this.ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    if (clearBg) {
      this.ctx.fillStyle = '#1c2b36';
      this.ctx.fillRect(0, 0, screenW, screenH);
    }
  }

  public drawWallpaper(
    source: CanvasImageSource | null,
    _serial: number,
    fill: number,
    srcW: number,
    srcH: number,
    screenW: number,
    screenH: number
  ): void {
    if (!this.ctx || !source || !srcW || !srcH) return;
    this.wallpaperSource = source;
    this.wallpaperW = srcW;
    this.wallpaperH = srcH;
    let dx = 0, dy = 0, dw = screenW, dh = screenH;
    if (fill === 1 || fill === 2) {
      const k = fill === 1 ? Math.min(screenW / srcW, screenH / srcH) : Math.max(screenW / srcW, screenH / srcH);
      dw = srcW * k;
      dh = srcH * k;
      dx = (screenW - dw) / 2;
      dy = (screenH - dh) / 2;
    }
    this.ctx.drawImage(this.wallpaperSource, dx, dy, dw, dh);
  }

  public drawQuad(
    tex: DisplayTextureHandle,
    x: number,
    y: number,
    w: number,
    h: number,
    _swizzle: boolean,
    flip: boolean,
    _opaque: boolean,
    fade: number
  ): void {
    if (!this.ctx) return;
    const soft = tex.native as SoftTex;
    this.ctx.save();
    this.ctx.globalAlpha = fade;
    this.ctx.imageSmoothingEnabled = !tex.nearest;
    if (flip) {
      this.ctx.translate(x, y + h);
      this.ctx.scale(1, -1);
      this.ctx.drawImage(soft.canvas, 0, 0, w, h);
    } else {
      this.ctx.drawImage(soft.canvas, x, y, w, h);
    }
    this.ctx.restore();
  }

  public endScene(): void {}

  public shot(): string {
    return this.canvas.toDataURL('image/png');
  }

  public destroy(): void {
    this.ctx = null;
    this.canvas.remove();
  }
}
