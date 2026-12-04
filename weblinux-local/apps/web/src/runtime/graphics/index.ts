export * from './GraphicsCapabilities';
export * from './WebGPUBackend';
export * from './WebGL2Backend';
export * from './SoftwareBackend';
export * from './GraphicsManager';
export * from './GraphicsBenchmark';

import { graphicsManager } from './GraphicsManager';
import { runGraphicsBackendComparison } from './GraphicsBenchmark';

if (typeof window !== 'undefined') {
  (window as any).rvGraphics = {
    manager: graphicsManager,
    detectCapabilities: (refresh = true) => graphicsManager.getCapabilities(refresh),
    createBackend: (stage: HTMLElement, kind?: any) => graphicsManager.createBackend(stage, kind),
    getConfiguredBackend: () => graphicsManager.getConfiguredBackend(),
    setConfiguredBackend: (kind: any) => graphicsManager.setConfiguredBackend(kind),
    getActiveBackend: () => graphicsManager.getActiveBackend(),
    getBackendKind: () => graphicsManager.getActiveBackend()?.kind || 'webgl2',
    getFallbackReason: () => graphicsManager.getFallbackReason(),
    runBenchmark: () => runGraphicsBackendComparison(),
  };
}
