/**
 * Stage 3 & 6 — GPUPerformanceMonitor
 *
 * Tracks per-device CPU submission, GPU execution times, transfer latencies,
 * and resource allocations.
 */

export interface GpuSample {
  role: string;
  workload: string;
  cpuSubmitMs: number;
  gpuExecMs: number | null;
  transferMs: number;
  timestamp: number;
}

export class GPUPerformanceMonitor {
  private samples: GpuSample[] = [];

  public record(sample: GpuSample): void {
    this.samples.push(sample);
    if (this.samples.length > 500) {
      this.samples.splice(0, this.samples.length - 500);
    }
  }

  public getSummary(): {
    count: number;
    avgCpuSubmitMs: number;
    avgTransferMs: number;
    recent: GpuSample[];
  } {
    const n = this.samples.length;
    const avgCpu = n ? this.samples.reduce((a, b) => a + b.cpuSubmitMs, 0) / n : 0;
    const avgTx = n ? this.samples.reduce((a, b) => a + b.transferMs, 0) / n : 0;
    return {
      count: n,
      avgCpuSubmitMs: Number(avgCpu.toFixed(3)),
      avgTransferMs: Number(avgTx.toFixed(3)),
      recent: this.samples.slice(-10),
    };
  }

  public clear(): void {
    this.samples = [];
  }
}
