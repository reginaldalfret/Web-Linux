export * from './GraphicsCapabilities';
export * from './WebGPUBackend';
export * from './WebGL2Backend';
export * from './SoftwareBackend';
export * from './GraphicsManager';
export * from './GraphicsBenchmark';
export * from './WebGPUGuestPrototype';
export * from './GPUDeviceRegistry';
export * from './GPUTransferManager';
export * from './GPUWorkloadScheduler';
export * from './GPUPerformanceMonitor';
export * from './MultiGPUManager';

import { graphicsManager } from './GraphicsManager';
import { detectMultiAdapterCapabilities } from './GraphicsCapabilities';
import { runGraphicsBackendComparison } from './GraphicsBenchmark';
import { runPhase28BComparison } from './WebGPUGuestPrototype';
import { multiGpuManager } from './MultiGPUManager';

if (typeof window !== 'undefined') {
  (window as any).rvGraphics = {
    manager: graphicsManager,
    detectCapabilities: (refresh = true) => graphicsManager.getCapabilities(refresh),
    detectMultiAdapter: () => detectMultiAdapterCapabilities(),
    createBackend: (stage: HTMLElement, kind?: any) => graphicsManager.createBackend(stage, kind),
    getConfiguredBackend: () => graphicsManager.getConfiguredBackend(),
    setConfiguredBackend: (kind: any) => graphicsManager.setConfiguredBackend(kind),
    getActiveBackend: () => graphicsManager.getActiveBackend(),
    getBackendKind: () => graphicsManager.getActiveBackend()?.kind || 'webgl2',
    getFallbackReason: () => graphicsManager.getFallbackReason(),
    runBenchmark: () => runGraphicsBackendComparison(),
    runGuestPrototypeBenchmark: () => runPhase28BComparison(),
  };
  (window as any).rvMultiGpu = {
    manager: multiGpuManager,
    init: () => multiGpuManager.init(),
    getStatus: () => multiGpuManager.getStatus(),
    runBenchmark: () => multiGpuManager.runMultiGpuBenchmark(),
    destroy: () => multiGpuManager.destroy(),
  };
}
