/**
 * Phase 34 — WebAssembly-Native Linux Machine Coordinator
 * Experimental `wasm-native` runtime profile that coordinates kernel validation,
 * Full-MMU address spaces, scheduler, process runtime, syscall bridge, and browser devices,
 * while preserving the existing RISC-V runtime as the default production path.
 */

import { WasmKernelLoader } from './WasmKernelLoader.ts';
import type { KernelArtifactSpec, LoadedKernelArtifact } from './WasmKernelLoader.ts';
import { WasmMemoryManager } from './WasmMemoryManager.ts';
import { WasmCpuScheduler } from './WasmCpuScheduler.ts';
import { WasmProcessRuntime } from './WasmProcessRuntime.ts';
import { WasmSyscallBridge } from './WasmSyscallBridge.ts';
import {
  WasmConsoleDevice,
  WasmBlockDevice,
  WasmNetworkDevice,
  WasmTimerDevice,
  WasmEntropyDevice,
  WasmAudioDevice,
  WasmGraphicsDevice,
} from './WasmDevices.ts';
import { probeRuntimeCapabilities } from '../capabilities/browserCapabilities.ts';
import type { RuntimeCapabilityReport } from '../capabilities/browserCapabilities.ts';
import { runWasmBootPreflight } from './WasmBootPreflight.ts';
import type { WasmBootPreflightReport } from './WasmBootPreflight.ts';

export class WasmLinuxMachine {
  public readonly profile = 'experimental-wasm-native' as const;
  public readonly kernelLoader = new WasmKernelLoader();
  public readonly memoryManager = new WasmMemoryManager();
  public readonly scheduler: WasmCpuScheduler;
  public readonly processRuntime: WasmProcessRuntime;
  public readonly consoleDevice = new WasmConsoleDevice();
  public readonly blockDevice = new WasmBlockDevice();
  public readonly networkDevice = new WasmNetworkDevice();
  public readonly timerDevice = new WasmTimerDevice();
  public readonly entropyDevice = new WasmEntropyDevice();
  public readonly audioDevice = new WasmAudioDevice();
  public readonly graphicsDevice = new WasmGraphicsDevice();
  public readonly syscallBridge: WasmSyscallBridge;
  private loadedKernel: LoadedKernelArtifact | null = null;

  constructor(maxWorkers = 4) {
    this.scheduler = new WasmCpuScheduler(maxWorkers);
    this.processRuntime = new WasmProcessRuntime(this.memoryManager, this.scheduler);
    this.syscallBridge = new WasmSyscallBridge(this.processRuntime, this.consoleDevice);
  }

  public preflight(): WasmBootPreflightReport {
    return runWasmBootPreflight();
  }

  public async probeCapabilities(): Promise<RuntimeCapabilityReport> {
    return probeRuntimeCapabilities();
  }

  public async verifyKernel(wasmBytes: Uint8Array, spec: KernelArtifactSpec): Promise<LoadedKernelArtifact> {
    this.loadedKernel = await this.kernelLoader.loadAndVerify(wasmBytes, spec);
    return this.loadedKernel;
  }

  public getLoadedKernel(): LoadedKernelArtifact | null {
    return this.loadedKernel;
  }
}
