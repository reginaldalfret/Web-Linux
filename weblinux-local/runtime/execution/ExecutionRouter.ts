/**
 * Phase 32 — Execution Router
 * Selects and validates the safest, fastest execution target (`direct-wasm`, `aot-wasm`, `riscv-jit`)
 * based on declared binary format, integrity verification, and compatibility rules.
 *
 * Compatibility rule: A `riscv64-elf` Linux process is never silently routed into a disconnected
 * browser-native WASI workspace; compatibility takes precedence over raw speed.
 */

import { DirectWasmExecutor } from './DirectWasmExecutor.ts';
import { AotModuleRegistry } from './AotModuleRegistry.ts';
import { sharedExecutionProfiler } from '../performance/ExecutionProfiler.ts';

export type ExecutionTarget = 'direct-wasm' | 'aot-wasm' | 'riscv-jit' | 'wasm32-hwjs';
export type BinaryFormat = 'wasm-wasi' | 'aot-wasm-bundle' | 'riscv64-elf' | 'wasm32-hwjs-linux';

export interface ExecutionManifest {
  schemaVersion: 1;
  appId: string;
  binaryFormat: BinaryFormat;
  isa: 'wasm32' | 'wasm64' | 'riscv64';
  abi: 'wasi-preview1' | 'weblinux-aot' | 'linux-elf' | 'wasm32-hwjs-linux';
  sha256: string;
  requiredImports?: string[];
  memoryPages?: number;
  threads?: boolean;
  requiresLinuxKernelProcess?: boolean;
  preferredTarget: ExecutionTarget;
  fallbackTarget: ExecutionTarget;
}

export interface RoutingDecision {
  appId: string;
  selectedTarget: ExecutionTarget;
  fallbackUsed: boolean;
  fallbackReason: string | null;
  integrityVerified: boolean;
  timestamp: string;
}

async function computeSha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class ExecutionRouter {
  private readonly history: RoutingDecision[] = [];
  public readonly directExecutor = new DirectWasmExecutor();
  public readonly aotRegistry = new AotModuleRegistry();

  public getRoutingHistory(): RoutingDecision[] {
    return this.history.slice();
  }

  public async route(
    manifest: ExecutionManifest,
    payloadBytes?: Uint8Array,
    rvSha256 = 'any'
  ): Promise<RoutingDecision> {
    if (manifest.schemaVersion !== 1 || !manifest.appId || !/^[0-9a-f]{64}$/i.test(manifest.sha256)) {
      throw new Error(`ExecutionRouter: invalid execution manifest for ${manifest?.appId || 'unknown'}`);
    }

    let integrityVerified = false;
    if (payloadBytes) {
      const actualHash = await computeSha256Hex(payloadBytes);
      if (actualHash !== manifest.sha256.toLowerCase()) {
        return this.record({
          appId: manifest.appId,
          selectedTarget: manifest.fallbackTarget,
          fallbackUsed: true,
          fallbackReason: `SHA-256 mismatch (expected ${manifest.sha256.slice(0, 12)}, got ${actualHash.slice(0, 12)})`,
          integrityVerified: false,
          timestamp: new Date().toISOString(),
        });
      }
      integrityVerified = true;
    }

    // Rule 0: Native wasm32-hwjs Linux 6.12 kernel/userspace profile
    if (manifest.binaryFormat === 'wasm32-hwjs-linux') {
      return this.record({
        appId: manifest.appId,
        selectedTarget: 'wasm32-hwjs',
        fallbackUsed: false,
        fallbackReason: null,
        integrityVerified,
        timestamp: new Date().toISOString(),
      });
    }

    // Rule 1: Genuine Linux kernel process requirement cannot be satisfied by browser-native WASI
    if (manifest.requiresLinuxKernelProcess || manifest.binaryFormat === 'riscv64-elf') {
      if (manifest.preferredTarget === 'aot-wasm') {
        const aotHit = this.aotRegistry.get(manifest.appId, manifest.sha256, rvSha256);
        if (aotHit) {
          return this.record({
            appId: manifest.appId,
            selectedTarget: 'aot-wasm',
            fallbackUsed: false,
            fallbackReason: null,
            integrityVerified,
            timestamp: new Date().toISOString(),
          });
        }
        return this.record({
          appId: manifest.appId,
          selectedTarget: 'riscv-jit',
          fallbackUsed: true,
          fallbackReason: 'AOT precompiled module not present or incompatible; falling back to riscv-jit',
          integrityVerified,
          timestamp: new Date().toISOString(),
        });
      }

      return this.record({
        appId: manifest.appId,
        selectedTarget: 'riscv-jit',
        fallbackUsed: manifest.preferredTarget !== 'riscv-jit',
        fallbackReason: manifest.preferredTarget !== 'riscv-jit'
          ? 'Linux kernel process semantics require riscv-jit rather than browser-native direct-wasm'
          : null,
        integrityVerified,
        timestamp: new Date().toISOString(),
      });
    }

    // Rule 2: Direct-Wasm target for compatible WASI/Wasm binaries
    if (manifest.binaryFormat === 'wasm-wasi' && manifest.preferredTarget === 'direct-wasm') {
      if (manifest.threads && typeof SharedArrayBuffer !== 'function') {
        return this.record({
          appId: manifest.appId,
          selectedTarget: manifest.fallbackTarget,
          fallbackUsed: true,
          fallbackReason: 'SharedArrayBuffer unavailable for threaded Wasm module',
          integrityVerified,
          timestamp: new Date().toISOString(),
        });
      }
      if (payloadBytes && !WebAssembly.validate(payloadBytes)) {
        return this.record({
          appId: manifest.appId,
          selectedTarget: manifest.fallbackTarget,
          fallbackUsed: true,
          fallbackReason: 'WebAssembly.validate failed; falling back',
          integrityVerified,
          timestamp: new Date().toISOString(),
        });
      }
      if (payloadBytes) {
        const { module } = await this.directExecutor.compile(payloadBytes, manifest.sha256);
        const imp = DirectWasmExecutor.validateModuleImports(module, manifest.requiredImports);
        if (!imp.valid) {
          return this.record({
            appId: manifest.appId,
            selectedTarget: manifest.fallbackTarget,
            fallbackUsed: true,
            fallbackReason: `Disallowed Wasm imports: ${imp.disallowedImports.map((i) => `${i.module}.${i.name}`).join(', ')}`,
            integrityVerified,
            timestamp: new Date().toISOString(),
          });
        }
      }
      return this.record({
        appId: manifest.appId,
        selectedTarget: 'direct-wasm',
        fallbackUsed: false,
        fallbackReason: null,
        integrityVerified,
        timestamp: new Date().toISOString(),
      });
    }

    // Rule 3: AOT Wasm bundle
    if (manifest.binaryFormat === 'aot-wasm-bundle') {
      const aotHit = this.aotRegistry.get(manifest.appId, manifest.sha256, rvSha256);
      if (aotHit) {
        return this.record({
          appId: manifest.appId,
          selectedTarget: 'aot-wasm',
          fallbackUsed: false,
          fallbackReason: null,
          integrityVerified,
          timestamp: new Date().toISOString(),
        });
      }
      return this.record({
        appId: manifest.appId,
        selectedTarget: manifest.fallbackTarget,
        fallbackUsed: true,
        fallbackReason: 'AOT bundle not loaded in registry',
        integrityVerified,
        timestamp: new Date().toISOString(),
      });
    }

    return this.record({
      appId: manifest.appId,
      selectedTarget: manifest.fallbackTarget,
      fallbackUsed: true,
      fallbackReason: `Unsupported format ${manifest.binaryFormat}`,
      integrityVerified,
      timestamp: new Date().toISOString(),
    });
  }

  private record(decision: RoutingDecision): RoutingDecision {
    this.history.push(decision);
    if (this.history.length > 200) this.history.shift();
    sharedExecutionProfiler.recordRouterExecution(decision.selectedTarget, decision.fallbackReason);
    return decision;
  }
}
