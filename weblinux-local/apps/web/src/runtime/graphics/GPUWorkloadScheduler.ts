/**
 * Stage 4 — GPUWorkloadScheduler
 *
 * Workload-aware scheduling across low-power (Intel) and high-performance (NVIDIA)
 * adapters. Only dispatches cross-GPU work when distinct physical GPUs are
 * genuinely exposed AND transfer cost is justified.
 */

import type { GPUDeviceRegistry, LogicalGpuRole, RegisteredGpuDevice } from './GPUDeviceRegistry';

export type GpuWorkloadKind =
  | 'desktop_composition'
  | 'lightweight_ui'
  | 'heavy_shader'
  | 'large_image_processing'
  | 'gpu_compute';

export interface ScheduledDecision {
  workload: GpuWorkloadKind;
  targetRole: LogicalGpuRole;
  targetDevice: RegisteredGpuDevice | null;
  crossGpuTransferRequired: boolean;
  reason: string;
}

export class GPUWorkloadScheduler {
  private registry: GPUDeviceRegistry;

  constructor(registry: GPUDeviceRegistry) {
    this.registry = registry;
  }

  public schedule(workload: GpuWorkloadKind, estimatedTransferMs = 0, estimatedComputeGainMs = 0): ScheduledDecision {
    const lp = this.registry.get('low-power');
    const hp = this.registry.get('high-performance');

    if (!this.registry.distinctPhysicalGpus) {
      const primary = hp || lp;
      return {
        workload,
        targetRole: primary?.role || 'high-performance',
        targetDevice: primary,
        crossGpuTransferRequired: false,
        reason: 'Single physical GPU exposed by browser; avoiding cross-device copy overhead',
      };
    }

    if (workload === 'desktop_composition' || workload === 'lightweight_ui') {
      return {
        workload,
        targetRole: lp ? 'low-power' : 'high-performance',
        targetDevice: lp || hp,
        crossGpuTransferRequired: false,
        reason: 'Display-connected low-power GPU handles lightweight 2D composition',
      };
    }

    // Heavy workloads: offload to high-performance GPU only if gain > transfer cost
    if (hp && estimatedComputeGainMs >= estimatedTransferMs) {
      return {
        workload,
        targetRole: 'high-performance',
        targetDevice: hp,
        crossGpuTransferRequired: Boolean(lp),
        reason: 'High-performance discrete GPU selected for heavy shader/compute workload',
      };
    }

    return {
      workload,
      targetRole: lp ? 'low-power' : 'high-performance',
      targetDevice: lp || hp,
      crossGpuTransferRequired: false,
      reason: 'Cross-GPU transfer cost exceeds compute gain; keeping workload on primary GPU',
    };
  }
}
