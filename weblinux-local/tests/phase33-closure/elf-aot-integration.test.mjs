import test from 'node:test';
import assert from 'node:assert/strict';
import { parseRiscvElf64 } from '../../runtime/execution/elf/RiscvElfParser.ts';
import { ElfAotPipeline } from '../../runtime/execution/elf/ElfAotPipeline.ts';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';

const encR = (f7, rs2, rs1, f3, rd, op = 0x33) => ((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encI = (imm, rs1, f3, rd, op = 0x13) => (((imm & 0xfff) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encB = (imm, rs2, rs1, f3, op = 0x63) => ((((imm >>> 12) & 1) << 31) | (((imm >>> 5) & 0x3f) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (((imm >>> 1) & 0xf) << 8) | (((imm >>> 11) & 1) << 7) | op) >>> 0;
const encJ = (imm, rd, op = 0x6f) => ((((imm >>> 20) & 1) << 31) | (((imm >>> 1) & 0x3ff) << 21) | (((imm >>> 11) & 1) << 20) | (((imm >>> 12) & 0xff) << 12) | (rd << 7) | op) >>> 0;

/**
 * Builds a valid static ELF64 little-endian RISC-V (`EM_RISCV=243`) executable with:
 *   - 64-byte ELF64 header
 *   - 1x PT_LOAD program header (or extra PT_DYNAMIC if requested)
 *   - .text, .rodata, .shstrtab (and optional .rela.text) section headers
 */
export function buildRiscvElf64(instructions, rodataBytes = new Uint8Array(0), opts = {}) {
  const shstrtab = Buffer.from('\0.text\0.rodata\0.shstrtab\0.rela.text\0');
  const textBytes = new Uint8Array(instructions.length * 4);
  const tv = new DataView(textBytes.buffer);
  for (let i = 0; i < instructions.length; i++) tv.setUint32(i * 4, instructions[i] >>> 0, true);

  const phCount = opts.withDynamic ? 2 : 1;
  const shCount = opts.withRela ? 5 : 4; // null, .text, .rodata, .shstrtab, [.rela.text]

  const phOff = 64;
  const textOff = phOff + phCount * 56;
  const rodataOff = textOff + textBytes.byteLength;
  const shstrOff = rodataOff + rodataBytes.byteLength;
  const relaOff = shstrOff + shstrtab.byteLength;
  const relaSize = opts.withRela ? 24 : 0;
  const shOff = relaOff + relaSize;
  const totalSize = shOff + shCount * 64;

  const buf = new Uint8Array(totalSize);
  const v = new DataView(buf.buffer);

  // e_ident
  buf.set([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0], 0);
  v.setUint16(16, opts.eType ?? 2, true);        // ET_EXEC
  v.setUint16(18, opts.eMachine ?? 243, true);   // EM_RISCV
  v.setUint32(20, 1, true);                      // EV_CURRENT
  v.setBigUint64(24, BigInt(opts.entryPoint ?? 0x10000), true);
  v.setBigUint64(32, BigInt(phOff), true);
  v.setBigUint64(40, BigInt(shOff), true);
  v.setUint16(52, 64, true);                     // ehsize
  v.setUint16(54, 56, true);                     // phentsize
  v.setUint16(56, phCount, true);
  v.setUint16(58, 64, true);                     // shentsize
  v.setUint16(60, shCount, true);
  v.setUint16(62, 3, true);                      // shstrndx

  // PT_LOAD covering [textOff .. rodataOff+rodataLen] at vaddr 0x10000
  v.setUint32(phOff, 1, true);                   // PT_LOAD
  v.setUint32(phOff + 4, 5, true);               // PF_R | PF_X
  v.setBigUint64(phOff + 8, BigInt(textOff), true);
  v.setBigUint64(phOff + 16, 0x10000n, true);
  v.setBigUint64(phOff + 24, 0x10000n, true);
  v.setBigUint64(phOff + 32, BigInt(textBytes.byteLength + rodataBytes.byteLength), true);
  v.setBigUint64(phOff + 40, BigInt(textBytes.byteLength + rodataBytes.byteLength), true);
  v.setBigUint64(phOff + 48, 0x1000n, true);

  if (opts.withDynamic) {
    const dOff = phOff + 56;
    v.setUint32(dOff, 2, true);                  // PT_DYNAMIC
  }

  buf.set(textBytes, textOff);
  buf.set(rodataBytes, rodataOff);
  buf.set(shstrtab, shstrOff);

  // Section 1: .text (name off = 1)
  const writeSh = (idx, nameOff, type, flags, addr, offset, size) => {
    const o = shOff + idx * 64;
    v.setUint32(o, nameOff, true);
    v.setUint32(o + 4, type, true);
    v.setBigUint64(o + 8, BigInt(flags), true);
    v.setBigUint64(o + 16, BigInt(addr), true);
    v.setBigUint64(o + 24, BigInt(offset), true);
    v.setBigUint64(o + 32, BigInt(size), true);
  };
  writeSh(1, 1, 1, 6, 0x10000, textOff, textBytes.byteLength);
  writeSh(2, 7, 1, 2, 0x1000, rodataOff, rodataBytes.byteLength); // .rodata mapped at 0x1000 inside 64KiB AOT memory
  writeSh(3, 15, 3, 0, 0, shstrOff, shstrtab.byteLength);
  if (opts.withRela) writeSh(4, 25, 4 /* SHT_RELA */, 0, 0, relaOff, 24);

  return buf;
}

test('Phase 33.1-ELF-1: Real static RISC-V ELF64 (.text + .rodata + function call + M-ext checksum) executes end-to-end via ElfAotPipeline', async () => {
  // Payload in .rodata at vaddr 0x1000 (4096): "WebLinux-ELF-AOT" (16 bytes)
  const rodata = new TextEncoder().encode('WebLinux-ELF-AOT');
  // RISC-V program:
  //   0: addi x5, x0, 0         (hash = 0)
  //   4: addi x6, x0, 0         (i = 0)
  //   8: addi x7, x0, 16        (len = 16)
  //  12: jal  x1, +24           (call mix_byte_fn at PC=36? wait: let's keep simple fn at PC=32!)
  // Let's write:
  //   0: addi x5, x0, 0x1000? (0x1000 overflows 12-bit signed! Use lui x8, 1 -> 0x1000)
  //   0: lui  x8, 1             (x8 = 4096 = .rodata)
  //   4: addi x5, x0, 0         (acc = 0)
  //   8: addi x6, x0, 0         (i = 0)
  //  12: addi x7, x0, 16        (n = 16)
  //  16: addi x12, x0, 31       (prime = 31)
  //  20: add  x9, x8, x6        (ptr = x8 + i)
  //  24: lbu  x13, 0(x9)        (byte = mem[ptr])
  //  28: mul  x5, x5, x12       (acc = acc * 31)
  //  32: add  x5, x5, x13       (acc = acc + byte)
  //  36: addi x6, x6, 1         (i++)
  //  40: blt  x6, x7, -20       (if i < 16 jump to 20)
  //  44: jal  x1, +12           (call finalize(x5) at PC=56)
  //  48: add  x10, x10, x11     (add caller arg a1)
  //  52: ret                    (jalr x0, x0, 0 -> sentinel ra=0! Wait: x1 was modified by JAL! Save/restore or use x14=0 and jalr x0, x14, 0!)
  //  56: xor  x10, x5, x10      (finalize: a0 = acc ^ a0)
  //  60: jalr x0, x1, 0         (return to PC=48)
  const prog = [
    ((1 << 12) | (8 << 7) | 0x37) >>> 0, // lui x8, 1 (4096)
    encI(0, 0, 0, 5),                    // addi x5, x0, 0
    encI(0, 0, 0, 6),                    // addi x6, x0, 0
    encI(16, 0, 0, 7),                   // addi x7, x0, 16
    encI(31, 0, 0, 12),                  // addi x12, x0, 31
    encR(0x00, 6, 8, 0, 9),              // add x9, x8, x6
    encI(0, 9, 4, 13, 0x03),             // lbu x13, 0(x9)
    encR(0x01, 12, 5, 0, 5),             // mul x5, x5, x12
    encR(0x00, 13, 5, 0, 5),             // add x5, x5, x13
    encI(1, 6, 0, 6),                    // addi x6, x6, 1
    encB(-20, 7, 6, 4),                  // blt x6, x7, 20
    encJ(12, 1),                         // jal x1, 56
    encR(0x00, 11, 10, 0, 10),           // add x10, x10, x11
    0x00000067,                          // jalr x0, x0, 0 (return to host!)
    encR(0x00, 10, 5, 4, 10),            // xor x10, x5, x10
    0x00008067,                          // ret (to PC=48)
  ];

  // Expected result computed independently in JS:
  let acc = 0n;
  for (const byte of rodata) acc = BigInt.asIntN(64, acc * 31n + BigInt(byte));
  const seed = 123n;
  const arg1 = 45n;
  const expected = BigInt.asIntN(64, (acc ^ seed) + arg1);

  const elfBytes = buildRiscvElf64(prog, rodata);
  const parsed = parseRiscvElf64(elfBytes);
  assert.equal(parsed.valid, true);
  assert.equal(parsed.isStatic, true);
  assert.equal(parsed.machine, 243);

  const router = new ExecutionRouter();
  const pipeline = new ElfAotPipeline();
  const build = await pipeline.prepareElf('rodata-checksum-elf', elfBytes, router);
  assert.equal(build.supported, true);
  assert.ok(build.wasmSha256 && build.elfSha256);

  const execRes = await pipeline.executePreparedElf('rodata-checksum-elf', elfBytes, router, seed, arg1);
  assert.equal(execRes.target, 'aot-wasm');
  assert.equal(execRes.returnValue, expected);
  assert.equal(execRes.routing.integrityVerified, true);
});

test('Phase 33.1-ELF-2: Negative cases (dynamic ELF, relocated ELF, ECALL, bad magic, OOB entry, tampered ELF) safely fall back to riscv-jit', async () => {
  const router = new ExecutionRouter();
  const pipeline = new ElfAotPipeline();
  const simpleProg = [encI(1, 10, 0, 10), 0x00000067];

  // 1. Dynamic ELF (PT_DYNAMIC)
  const dynElf = buildRiscvElf64(simpleProg, new Uint8Array(0), { withDynamic: true });
  const rDyn = await pipeline.prepareElf('dyn-elf', dynElf, router);
  assert.equal(rDyn.supported, false);
  assert.match(rDyn.fallbackReason || '', /Dynamic ELF/i);

  // 2. Relocated ELF (SHT_RELA)
  const relaElf = buildRiscvElf64(simpleProg, new Uint8Array(0), { withRela: true });
  const rRela = await pipeline.prepareElf('rela-elf', relaElf, router);
  assert.equal(rRela.supported, false);
  assert.match(rRela.fallbackReason || '', /relocations/i);

  // 3. Unsupported ECALL instruction
  const ecallElf = buildRiscvElf64([0x00000073]);
  const rEcall = await pipeline.prepareElf('ecall-elf', ecallElf, router);
  assert.equal(rEcall.supported, false);
  assert.match(rEcall.fallbackReason || '', /0x73/);

  // 4. Corrupted ELF magic / wrong machine / OOB entry
  assert.equal(parseRiscvElf64(new Uint8Array([1, 2, 3, 4])).valid, false);
  const badMach = buildRiscvElf64(simpleProg, new Uint8Array(0), { eMachine: 62 /* x86_64 */ });
  assert.equal(parseRiscvElf64(badMach).valid, false);
  const badEntry = buildRiscvElf64(simpleProg, new Uint8Array(0), { entryPoint: 0x999999 });
  assert.equal(parseRiscvElf64(badEntry).valid, false);

  // 5. Tampered ELF after prepareElf -> ExecutionRouter rejects hash mismatch & falls back
  const validElf = buildRiscvElf64(simpleProg);
  await pipeline.prepareElf('tamper-elf', validElf, router);
  const tampered = new Uint8Array(validElf);
  tampered[tampered.length - 1] ^= 0xff;
  const execTampered = await pipeline.executePreparedElf('tamper-elf', tampered, router);
  assert.equal(execTampered.target, 'riscv-jit');
});
