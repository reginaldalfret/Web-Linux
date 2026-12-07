/**
 * Phase 33.1 — RISC-V ELF64 Parser & Validator
 * Parses ELF64 little-endian RISC-V (`EM_RISCV = 243`) binaries, validates program headers
 * (`PT_LOAD`, `PT_DYNAMIC`, `PT_INTERP`) and section headers (`.text`, `.rodata`, `.data`, `.rela.*`),
 * and explicitly classifies static vs dynamic/relocated binaries so unsafe ELFs fall back to `riscv-jit`.
 */

export interface Elf64ProgramHeader {
  type: number;
  flags: number;
  offset: number;
  vaddr: number;
  paddr: number;
  filesz: number;
  memsz: number;
  align: number;
}

export interface Elf64SectionHeader {
  name: string;
  type: number;
  flags: number;
  addr: number;
  offset: number;
  size: number;
  entsize: number;
}

export interface ParsedRiscvElf {
  valid: boolean;
  reason?: string;
  elfClass: number;
  endianness: 'little' | 'big' | 'unknown';
  type: number; // ET_EXEC=2, ET_DYN=3
  machine: number; // EM_RISCV=243
  entryPoint: number;
  isStatic: boolean;
  hasDynamicOrInterp: boolean;
  hasRelocations: boolean;
  programHeaders: Elf64ProgramHeader[];
  sections: Elf64SectionHeader[];
  textSection: { addr: number; offset: number; size: number; bytes: Uint8Array } | null;
  rodataSections: Array<{ name: string; addr: number; offset: number; size: number; bytes: Uint8Array }>;
}

const ET_EXEC = 2;
const ET_DYN = 3;
const EM_RISCV = 243;
const PT_LOAD = 1;
const PT_DYNAMIC = 2;
const PT_INTERP = 3;
const SHT_RELA = 4;
const SHT_REL = 9;

export function parseRiscvElf64(bytes: Uint8Array): ParsedRiscvElf {
  const baseFail = (reason: string): ParsedRiscvElf => ({
    valid: false,
    reason,
    elfClass: 0,
    endianness: 'unknown',
    type: 0,
    machine: 0,
    entryPoint: 0,
    isStatic: false,
    hasDynamicOrInterp: false,
    hasRelocations: false,
    programHeaders: [],
    sections: [],
    textSection: null,
    rodataSections: [],
  });

  if (bytes.byteLength < 64) return baseFail('ELF file smaller than 64-byte ELF64 header');
  if (bytes[0] !== 0x7f || bytes[1] !== 0x45 || bytes[2] !== 0x4c || bytes[3] !== 0x46) {
    return baseFail('Invalid ELF magic bytes');
  }

  const elfClass = bytes[4];
  if (elfClass !== 2) return baseFail(`Unsupported ELF class ${elfClass} (expected ELF64=2)`);

  const dataEnc = bytes[5];
  if (dataEnc !== 1) return baseFail(`Unsupported ELF endianness ${dataEnc} (expected little-endian=1)`);

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const type = view.getUint16(16, true);
  const machine = view.getUint16(18, true);
  if (machine !== EM_RISCV) return baseFail(`Unsupported ELF machine ${machine} (expected EM_RISCV=243)`);
  if (type !== ET_EXEC && type !== ET_DYN) return baseFail(`Unsupported ELF e_type ${type}`);

  const entryPoint = Number(view.getBigUint64(24, true));
  const phoff = Number(view.getBigUint64(32, true));
  const shoff = Number(view.getBigUint64(40, true));
  const phentsize = view.getUint16(54, true);
  const phnum = view.getUint16(56, true);
  const shentsize = view.getUint16(58, true);
  const shnum = view.getUint16(60, true);
  const shstrndx = view.getUint16(62, true);

  const programHeaders: Elf64ProgramHeader[] = [];
  if (phoff > 0 && phnum > 0) {
    if (phentsize < 56 || phoff + phnum * phentsize > bytes.byteLength) {
      return baseFail('Program header table exceeds ELF file bounds');
    }
    for (let i = 0; i < phnum; i++) {
      const off = phoff + i * phentsize;
      const pOffset = Number(view.getBigUint64(off + 8, true));
      const pFilesz = Number(view.getBigUint64(off + 32, true));
      const pMemsz = Number(view.getBigUint64(off + 40, true));
      if (pOffset + pFilesz > bytes.byteLength) {
        return baseFail(`Program header ${i} filesz exceeds ELF file bounds`);
      }
      if (pMemsz < pFilesz) {
        return baseFail(`Program header ${i} memsz < filesz`);
      }
      programHeaders.push({
        type: view.getUint32(off, true),
        flags: view.getUint32(off + 4, true),
        offset: pOffset,
        vaddr: Number(view.getBigUint64(off + 16, true)),
        paddr: Number(view.getBigUint64(off + 24, true)),
        filesz: pFilesz,
        memsz: pMemsz,
        align: Number(view.getBigUint64(off + 48, true)),
      });
    }
  }

  const sections: Elf64SectionHeader[] = [];
  if (shoff > 0 && shnum > 0) {
    if (shentsize < 64 || shoff + shnum * shentsize > bytes.byteLength) {
      return baseFail('Section header table exceeds ELF file bounds');
    }
    let shstrOff = 0;
    let shstrSize = 0;
    if (shstrndx < shnum) {
      const sOff = shoff + shstrndx * shentsize;
      shstrOff = Number(view.getBigUint64(sOff + 24, true));
      shstrSize = Number(view.getBigUint64(sOff + 32, true));
    }
    const readStr = (nameOff: number): string => {
      if (!shstrOff || shstrOff + nameOff >= bytes.byteLength) return '';
      let end = shstrOff + nameOff;
      const limit = Math.min(bytes.byteLength, shstrOff + shstrSize);
      while (end < limit && bytes[end] !== 0) end++;
      return new TextDecoder().decode(bytes.subarray(shstrOff + nameOff, end));
    };

    for (let i = 0; i < shnum; i++) {
      const off = shoff + i * shentsize;
      const sType = view.getUint32(off + 4, true);
      const sOffset = Number(view.getBigUint64(off + 24, true));
      const sSize = Number(view.getBigUint64(off + 32, true));
      if (sType !== 8 /* SHT_NOBITS */ && sOffset + sSize > bytes.byteLength) {
        return baseFail(`Section ${i} exceeds ELF file bounds`);
      }
      sections.push({
        name: readStr(view.getUint32(off, true)),
        type: sType,
        flags: Number(view.getBigUint64(off + 8, true)),
        addr: Number(view.getBigUint64(off + 16, true)),
        offset: sOffset,
        size: sSize,
        entsize: Number(view.getBigUint64(off + 56, true)),
      });
    }
  }

  const hasDynamicOrInterp = programHeaders.some((p) => p.type === PT_DYNAMIC || p.type === PT_INTERP);
  const hasRelocations = sections.some((s) => s.type === SHT_RELA || s.type === SHT_REL);
  const isStatic = type === ET_EXEC && !hasDynamicOrInterp;

  const textSec = sections.find((s) => s.name === '.text') || null;
  const textSection = textSec
    ? {
        addr: textSec.addr,
        offset: textSec.offset,
        size: textSec.size,
        bytes: bytes.subarray(textSec.offset, textSec.offset + textSec.size),
      }
    : null;

  const rodataSections = sections
    .filter((s) => s.name === '.rodata' || s.name === '.data')
    .map((s) => ({
      name: s.name,
      addr: s.addr,
      offset: s.offset,
      size: s.size,
      bytes: bytes.subarray(s.offset, s.offset + s.size),
    }));

  const loadable = programHeaders.filter((p) => p.type === PT_LOAD);
  const entryInLoad =
    loadable.length === 0 ||
    loadable.some((p) => entryPoint >= p.vaddr && entryPoint < p.vaddr + p.memsz);
  if (!entryInLoad) {
    return baseFail(`ELF entry point 0x${entryPoint.toString(16)} outside PT_LOAD segments`);
  }

  return {
    valid: true,
    elfClass,
    endianness: 'little',
    type,
    machine,
    entryPoint,
    isStatic,
    hasDynamicOrInterp,
    hasRelocations,
    programHeaders,
    sections,
    textSection,
    rodataSections,
  };
}
