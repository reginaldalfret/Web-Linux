/**
 * Phase 34 — Browser Hardware Abstraction Devices for WebAssembly-Native Linux
 * Reuses `validateRelayConfig` (network disabled by default) and existing OPFS/graphics boundaries.
 */

import { validateRelayConfig } from '../network/relayConfig.ts';

export class WasmConsoleDevice {
  private readonly outputLog: string[] = [];
  private readonly inputQueue: string[] = [];

  public writeOutput(text: string): void {
    this.outputLog.push(text);
    if (this.outputLog.length > 500) this.outputLog.shift();
  }

  public getOutput(): string {
    return this.outputLog.join('');
  }

  public pushInput(text: string): void {
    this.inputQueue.push(text);
  }

  public readInput(): string | null {
    return this.inputQueue.shift() ?? null;
  }
}

export class WasmBlockDevice {
  public readonly sectorSize = 512;
  private readonly sectors = new Map<number, Uint8Array>();

  public writeSector(lba: number, data: Uint8Array): void {
    if (data.byteLength !== this.sectorSize) throw new Error('Invalid sector write size');
    this.sectors.set(lba, new Uint8Array(data));
  }

  public readSector(lba: number): Uint8Array {
    return new Uint8Array(this.sectors.get(lba) ?? new Uint8Array(this.sectorSize));
  }
}

export class WasmNetworkDevice {
  private enabled = false;
  private validatedRelayUrl: string | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public getRelayUrl(): string | null {
    return this.validatedRelayUrl;
  }

  public configure(opts: { enableNetworking?: boolean; relayUrl?: string; allowLocalLoopback?: boolean }): void {
    const res = validateRelayConfig({
      enableNetworking: Boolean(opts.enableNetworking),
      networkRelayUri: opts.relayUrl,
      allowLocalLoopback: Boolean(opts.allowLocalLoopback),
    });
    if (!res.allowed && opts.enableNetworking) {
      throw new Error(`WasmNetworkDevice rejected unsafe relay configuration: ${res.reason}`);
    }
    this.enabled = res.allowed;
    this.validatedRelayUrl = res.allowed ? res.uri : null;
  }
}

export class WasmTimerDevice {
  public nowNs(): bigint {
    return BigInt(Math.round(performance.now() * 1_000_000));
  }
}

export class WasmEntropyDevice {
  public getRandomBytes(len: number): Uint8Array {
    const out = new Uint8Array(len);
    if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
      crypto.getRandomValues(out);
    }
    return out;
  }
}

export class WasmAudioDevice {
  public readonly sampleRate = 48000;
  public readonly channels = 2;
}

export class WasmGraphicsDevice {
  public readonly backendPreference = 'webgpu-or-webgl2';
}
