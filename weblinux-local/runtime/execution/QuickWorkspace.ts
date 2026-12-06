/**
 * Phase 32 — Quick Workspace (Browser-Native Direct-Wasm Mode)
 * Provides instant (< 10 ms) browser-native execution of compatible Wasm/WASI tools
 * independently of the full RISC-V Linux + KDE Plasma desktop session.
 *
 * Clearly labeled as `browser-native-workspace` (not a Linux kernel process).
 */

import { ExecutionRouter } from './ExecutionRouter.ts';
import type { ExecutionManifest, RoutingDecision } from './ExecutionRouter.ts';
import type { DirectWasmRunResult } from './DirectWasmExecutor.ts';

export interface QuickWorkspaceToolResult {
  toolId: string;
  routing: RoutingDecision;
  result?: DirectWasmRunResult;
  timeToInteractiveMs: number;
  mode: 'quick-workspace';
}

export class QuickWorkspace {
  public readonly router: ExecutionRouter;
  private readonly registry = new Map<string, { manifest: ExecutionManifest; bytes: Uint8Array }>();

  constructor(router = new ExecutionRouter()) {
    this.router = router;
  }

  public registerTool(manifest: ExecutionManifest, wasmBytes: Uint8Array): void {
    this.registry.set(manifest.appId, { manifest, bytes: wasmBytes });
  }

  public listTools(): ExecutionManifest[] {
    return Array.from(this.registry.values()).map((t) => t.manifest);
  }

  public async runTool(
    toolId: string,
    args: string[] = [],
    stdin: string | Uint8Array = '',
    files: Record<string, string | Uint8Array> = {}
  ): Promise<QuickWorkspaceToolResult> {
    const t0 = performance.now();
    const entry = this.registry.get(toolId);
    if (!entry) {
      throw new Error(`QuickWorkspace: unknown tool '${toolId}'`);
    }
    const routing = await this.router.route(entry.manifest, entry.bytes);
    if (routing.selectedTarget !== 'direct-wasm') {
      throw new Error(`QuickWorkspace: tool '${toolId}' routed to ${routing.selectedTarget} (${routing.fallbackReason || 'incompatible'})`);
    }
    const result = await this.router.directExecutor.execute(
      entry.bytes,
      {
        args: [toolId, ...args],
        stdin,
        files,
        allowedImportModules: entry.manifest.requiredImports,
      },
      entry.manifest.sha256
    );
    return {
      toolId,
      routing,
      result,
      timeToInteractiveMs: Number((performance.now() - t0).toFixed(3)),
      mode: 'quick-workspace',
    };
  }
}
