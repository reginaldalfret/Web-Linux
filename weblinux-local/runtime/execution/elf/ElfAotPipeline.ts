/**
 * Phase 33.1 — End-to-End RISC-V ELF AOT Pipeline
 * Connects `parseRiscvElf64` -> `translateRv64ToWasm` -> `AotModuleRegistry` -> `ExecutionRouter`
 * with strict cryptographic identity binding (`elfSha256` + `wasmSha256` + `translatorVersion`)
 * and automatic `riscv-jit` fallback for dynamic, relocated, or unsupported-instruction ELFs.
 */

import { parseRiscvElf64 } from './RiscvElfParser.ts';
import type { ParsedRiscvElf } from './RiscvElfParser.ts';
import { translateRv64ToWasm } from '../aot/RiscvAotTranslator.ts';
import { ExecutionRouter } from '../ExecutionRouter.ts';
import type { ExecutionManifest, RoutingDecision } from '../ExecutionRouter.ts';

export const ELF_AOT_TRANSLATOR_VERSION = 'p33.1-rv64im-v1';

export interface ElfAotBuildResult {
  supported: boolean;
  appId: string;
  elfSha256: string;
  wasmSha256?: string;
  translatorVersion: string;
  parsedElf: ParsedRiscvElf;
  wasmBytes?: Uint8Array;
  translateMs: number;
  compileMs?: number;
  fallbackReason?: string;
}

export interface ElfAotExecutionResult {
  target: 'aot-wasm' | 'riscv-jit';
  routing: RoutingDecision;
  elfSha256: string;
  wasmSha256?: string;
  translatorVersion: string;
  returnValue?: bigint;
  execMs?: number;
  fallbackReason?: string | null;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export class ElfAotPipeline {
  private readonly wasmHashes = new Map<string, string>();
  private readonly segmentSnapshots = new Map<string, Array<{ vaddr: number; bytes: Uint8Array }>>();

  public async prepareElf(
    appId: string,
    elfBytes: Uint8Array,
    router: ExecutionRouter,
    rvSha256 = 'any'
  ): Promise<ElfAotBuildResult> {
    const elfSha256 = await sha256Hex(elfBytes);
    const parsedElf = parseRiscvElf64(elfBytes);

    if (!parsedElf.valid) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: 0,
        fallbackReason: `Invalid RISC-V ELF64: ${parsedElf.reason}`,
      };
    }

    if (!parsedElf.isStatic || parsedElf.hasDynamicOrInterp) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: 0,
        fallbackReason: 'Dynamic ELF (PT_DYNAMIC/PT_INTERP) requires riscv-jit dynamic linker',
      };
    }

    if (parsedElf.hasRelocations) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: 0,
        fallbackReason: 'ELF contains unresolved SHT_RELA/SHT_REL relocations; falling back to riscv-jit',
      };
    }

    // Extract executable instruction bytes from .text or executable PT_LOAD segment
    let codeBytes: Uint8Array | null = parsedElf.textSection?.bytes || null;
    if (!codeBytes) {
      const execSeg = parsedElf.programHeaders.find((p) => p.type === 1 && (p.flags & 1) !== 0);
      if (execSeg) {
        const entryOffInSeg = parsedElf.entryPoint >= execSeg.vaddr ? parsedElf.entryPoint - execSeg.vaddr : 0;
        codeBytes = elfBytes.subarray(execSeg.offset + entryOffInSeg, execSeg.offset + execSeg.filesz);
      }
    }

    if (!codeBytes || codeBytes.byteLength < 4 || codeBytes.byteLength % 4 !== 0) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: 0,
        fallbackReason: 'Missing or unaligned 32-bit RISC-V instruction stream in ELF',
      };
    }

    const insnCount = codeBytes.byteLength / 4;
    const view = new DataView(codeBytes.buffer, codeBytes.byteOffset, codeBytes.byteLength);
    const instructions = new Uint32Array(insnCount);
    for (let i = 0; i < insnCount; i++) {
      instructions[i] = view.getUint32(i * 4, true);
    }

    const aot = translateRv64ToWasm(instructions);
    if (!aot.supported || !aot.wasmBytes) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: aot.translateMs,
        fallbackReason: `Unsupported RISC-V opcode ${aot.unsupportedOpcode} at insn #${aot.instructionCount}; falling back to riscv-jit`,
      };
    }

    if (!WebAssembly.validate(aot.wasmBytes)) {
      return {
        supported: false,
        appId,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        parsedElf,
        translateMs: aot.translateMs,
        fallbackReason: 'Generated AOT Wasm failed WebAssembly.validate()',
      };
    }

    const wasmSha256 = await sha256Hex(aot.wasmBytes);
    const entry = await router.aotRegistry.registerPrebuiltWasm(appId, elfSha256, aot.wasmBytes, rvSha256);
    const regKey = `${appId}:${elfSha256}:${rvSha256}`;
    this.wasmHashes.set(regKey, wasmSha256);

    // Record data/rodata segments within 64 KiB AOT linear memory
    const segs: Array<{ vaddr: number; bytes: Uint8Array }> = [];
    for (const s of parsedElf.rodataSections) {
      if (s.addr >= 0 && s.addr + s.size <= 65536) {
        segs.push({ vaddr: s.addr, bytes: new Uint8Array(s.bytes) });
      }
    }
    this.segmentSnapshots.set(regKey, segs);

    return {
      supported: true,
      appId,
      elfSha256,
      wasmSha256,
      translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
      parsedElf,
      wasmBytes: aot.wasmBytes,
      translateMs: aot.translateMs,
      compileMs: entry.compileMs,
    };
  }

  public async executePreparedElf(
    appId: string,
    elfBytes: Uint8Array,
    router: ExecutionRouter,
    a0 = 0n,
    a1 = 0n,
    rvSha256 = 'any',
    memLimit = 65536
  ): Promise<ElfAotExecutionResult> {
    const elfSha256 = await sha256Hex(elfBytes);
    const manifest: ExecutionManifest = {
      schemaVersion: 1,
      appId,
      binaryFormat: 'riscv64-elf',
      isa: 'riscv64',
      abi: 'linux-elf',
      sha256: elfSha256,
      requiresLinuxKernelProcess: true,
      preferredTarget: 'aot-wasm',
      fallbackTarget: 'riscv-jit',
    };

    const routing = await router.route(manifest, elfBytes, rvSha256);
    if (routing.selectedTarget !== 'aot-wasm') {
      return {
        target: 'riscv-jit',
        routing,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        fallbackReason: routing.fallbackReason,
      };
    }

    const entry = router.aotRegistry.get(appId, elfSha256, rvSha256);
    const regKey = `${appId}:${elfSha256}:${rvSha256}`;
    const wasmSha256 = this.wasmHashes.get(regKey);
    if (!entry || !wasmSha256) {
      return {
        target: 'riscv-jit',
        routing,
        elfSha256,
        translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
        fallbackReason: 'Missing AOT registry entry or module hash',
      };
    }

    const instance = await WebAssembly.instantiate(entry.module);
    const mem = instance.exports.memory as WebAssembly.Memory;
    const segs = this.segmentSnapshots.get(regKey) || [];
    if (mem && segs.length) {
      const targetMem = new Uint8Array(mem.buffer);
      for (const seg of segs) {
        if (seg.vaddr + seg.bytes.byteLength <= targetMem.byteLength) {
          targetMem.set(seg.bytes, seg.vaddr);
        }
      }
    }

    const runFn = instance.exports.run as (a0: bigint, a1: bigint, memLimit: number) => bigint;
    const t0 = performance.now();
    const returnValue = runFn(a0, a1, memLimit);
    const execMs = Number((performance.now() - t0).toFixed(4));

    return {
      target: 'aot-wasm',
      routing,
      elfSha256,
      wasmSha256,
      translatorVersion: ELF_AOT_TRANSLATOR_VERSION,
      returnValue,
      execMs,
      fallbackReason: null,
    };
  }
}
