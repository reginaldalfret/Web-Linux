/**
 * Stage 5 — GPUTransferManager
 *
 * Handles and benchmarks cross-device buffer & texture transfers.
 * WebGPU does not allow sharing GPUBuffer/GPUTexture handles across
 * independent GPUDevice instances, so cross-GPU transfers require
 * readback (copyTextureToBuffer + mapAsync) + upload (writeTexture).
 */

import type { RegisteredGpuDevice } from './GPUDeviceRegistry';

export interface CrossGpuTransferMetrics {
  width: number;
  height: number;
  byteSize: number;
  readbackMs: number;
  uploadMs: number;
  totalTransferMs: number;
  samePhysicalGpu: boolean;
}

export class GPUTransferManager {
  public async transferTextureAcrossDevices(
    src: RegisteredGpuDevice,
    dst: RegisteredGpuDevice,
    width: number,
    height: number
  ): Promise<CrossGpuTransferMetrics> {
    const bytesPerRow = Math.ceil((width * 4) / 256) * 256;
    const byteSize = bytesPerRow * height;

    const srcTex = src.device.createTexture({
      size: [width, height, 1],
      format: 'rgba8unorm',
      usage: 0x4 | 0x2 | 0x1, // TEXTURE_BINDING | COPY_DST | COPY_SRC
    });
    const initData = new Uint8Array(width * height * 4);
    initData.fill(0xaa);
    src.device.queue.writeTexture(
      { texture: srcTex },
      initData,
      { bytesPerRow: width * 4, rowsPerImage: height },
      { width, height, depthOrArrayLayers: 1 }
    );

    const readBuf = src.device.createBuffer({
      size: byteSize,
      usage: 0x8 | 0x1, // COPY_DST | MAP_READ
    });

    const t0 = performance.now();
    const enc = src.device.createCommandEncoder();
    enc.copyTextureToBuffer({ texture: srcTex }, { buffer: readBuf, bytesPerRow, rowsPerImage: height }, [width, height, 1]);
    src.device.queue.submit([enc.finish()]);
    await readBuf.mapAsync(0x1);
    const mapped = new Uint8Array(readBuf.getMappedRange());
    const cpuStaging = new Uint8Array(mapped.length);
    cpuStaging.set(mapped);
    readBuf.unmap();
    const readbackMs = performance.now() - t0;

    const dstTex = dst.device.createTexture({
      size: [width, height, 1],
      format: 'rgba8unorm',
      usage: 0x4 | 0x2,
    });

    const t1 = performance.now();
    dst.device.queue.writeTexture(
      { texture: dstTex },
      cpuStaging,
      { bytesPerRow, rowsPerImage: height },
      { width, height, depthOrArrayLayers: 1 }
    );
    await dst.device.queue.onSubmittedWorkDone();
    const uploadMs = performance.now() - t1;

    srcTex.destroy();
    readBuf.destroy();
    dstTex.destroy();

    return {
      width,
      height,
      byteSize,
      readbackMs: Number(readbackMs.toFixed(3)),
      uploadMs: Number(uploadMs.toFixed(3)),
      totalTransferMs: Number((readbackMs + uploadMs).toFixed(3)),
      samePhysicalGpu: src.identityKey === dst.identityKey,
    };
  }
}
