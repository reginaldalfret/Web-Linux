/**
 * Dual GPU Performance Directive — Dynamic Performance-First GPUWorkloadScheduler
 *
 * Treats both GPUs (Intel UHD + NVIDIA RTX 2050) as performance resources:
 *   - Benchmarks/calibrates per-adapter throughput (MPix/s)
 *   - Computes proportional partition ratios for parallel compute/image workloads
 *   - Dispatches independent workloads concurrently without blocking synchronization
 *   - Avoids cross-GPU transfers when transfer cost exceeds parallel speedup
 */

import type { GPUDeviceRegistry, LogicalGpuRole, RegisteredGpuDevice } from './GPUDeviceRegistry';

export type GpuWorkloadKind =
  | 'desktop_composition'
  | 'lightweight_ui'
  | 'heavy_shader'
  | 'large_image_processing'
  | 'gpu_compute'
  | 'partitioned_compute';

export interface AdapterThroughputProfile {
  role: LogicalGpuRole;
  throughputMPixSec: number;
  lastLatencyMs: number;
}

export interface ScheduledDecision {
  workload: GpuWorkloadKind;
  mode: 'single' | 'concurrent_split';
  targetRole: LogicalGpuRole;
  targetDevice: RegisteredGpuDevice | null;
  secondaryDevice?: RegisteredGpuDevice | null;
  primaryShare?: number;
  secondaryShare?: number;
  crossGpuTransferRequired: boolean;
  reason: string;
}

export class GPUWorkloadScheduler {
  private registry: GPUDeviceRegistry;
  private profiles = new Map<LogicalGpuRole, AdapterThroughputProfile>();

  constructor(registry: GPUDeviceRegistry) {
    this.registry = registry;
  }

  public updateThroughput(role: LogicalGpuRole, throughputMPixSec: number, lastLatencyMs: number): void {
    this.profiles.set(role, { role, throughputMPixSec, lastLatencyMs });
  }

  public getThroughput(role: LogicalGpuRole): AdapterThroughputProfile | null {
    return this.profiles.get(role) || null;
  }

  public computePartitionSplit(totalWorkMsEstimate: number, transferCostMs: number): {
    useDual: boolean;
    hpShare: number;
    lpShare: number;
    expectedWallMs: number;
  } {
    const hpProf = this.profiles.get('high-performance');
    const lpProf = this.profiles.get('low-power');
    if (!hpProf || !lpProf || hpProf.throughputMPixSec <= 0 || lpProf.throughputMPixSec <= 0) {
      return { useDual: false, hpShare: 1, lpShare: 0, expectedWallMs: totalWorkMsEstimate };
    }
    const sum = hpProf.throughputMPixSec + lpProf.throughputMPixSec;
    const hpShare = hpProf.throughputMPixSec / sum;
    const lpShare = lpProf.throughputMPixSec / sum;
    const singleBestMs = totalWorkMsEstimate * (lpProf.throughputMPixSec > hpProf.throughputMPixSec ? 1 : 1);
    const parallelMs = totalWorkMsEstimate * hpShare + transferCostMs;
    return {
      useDual: parallelMs < singleBestMs,
      hpShare: Number(hpShare.toFixed(4)),
      lpShare: Number(lpShare.toFixed(4)),
      expectedWallMs: Number(Math.min(singleBestMs, parallelMs).toFixed(3)),
    };
  }

  public schedule(workload: GpuWorkloadKind, estimatedTransferMs = 0, estimatedWorkMs = 20): ScheduledDecision {
    const lp = this.registry.get('low-power');
    const hp = this.registry.get('high-performance');

    if (workload === 'partitioned_compute' && lp && hp) {
      const split = this.computePartitionSplit(estimatedWorkMs, estimatedTransferMs);
      if (this.registry.distinctPhysicalGpus && split.useDual) {
        return {
          workload,
          mode: 'concurrent_split',
          targetRole: 'high-performance',
          targetDevice: hp,
          secondaryDevice: lp,
          primaryShare: split.hpShare,
          secondaryShare: split.lpShare,
          crossGpuTransferRequired: estimatedTransferMs > 0,
          reason: `Dynamic throughput partition (${Math.round(split.hpShare * 100)}%/${Math.round(split.lpShare * 100)}%) beats single-GPU latency`,
        };
      }
      if (!this.registry.distinctPhysicalGpus && estimatedTransferMs === 0) {
        return {
          workload,
          mode: 'concurrent_split',
          targetRole: 'high-performance',
          targetDevice: hp,
          secondaryDevice: lp,
          primaryShare: 0.5,
          secondaryShare: 0.5,
          crossGpuTransferRequired: false,
          reason: 'Browser exposes single physical GPU; dual-queue concurrent dispatch enabled without cross-GPU copy',
        };
      }
    }

    if (!this.registry.distinctPhysicalGpus) {
      const primary = hp || lp;
      return {
        workload,
        mode: 'single',
        targetRole: primary?.role || 'high-performance',
        targetDevice: primary,
        crossGpuTransferRequired: false,
        reason: 'Single physical GPU exposed by browser; keeping resource resident on primary GPU',
      };
    }

    // Both GPUs are performance resources: route based on measured throughput & transfer cost
    const lpProf = this.profiles.get('low-power');
    const hpProf = this.profiles.get('high-performance');
    if (lp && hp && lpProf && hpProf && lpProf.throughputMPixSec > hpProf.throughputMPixSec && estimatedTransferMs === 0) {
      return {
        workload,
        mode: 'single',
        targetRole: 'low-power',
        targetDevice: lp,
        crossGpuTransferRequired: false,
        reason: 'Intel adapter measured faster for this workload; dynamically selected',
      };
    }

    return {
      workload,
      mode: 'single',
      targetRole: hp ? 'high-performance' : 'low-power',
      targetDevice: hp || lp,
      crossGpuTransferRequired: false,
      reason: 'Selected highest-throughput resident GPU without unnecessary readback',
    };
  }
}
