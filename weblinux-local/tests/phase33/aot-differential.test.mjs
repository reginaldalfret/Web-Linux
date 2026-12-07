import test from 'node:test';
import assert from 'node:assert/strict';
import { translateRv64ToWasm, RV64_INSTRUCTION_COVERAGE } from '../../runtime/execution/aot/RiscvAotTranslator.ts';

// Exact 64-bit RV64I + M reference interpreter for differential verification
function runRv64Reference(instructions, a0, a1, memLimit = 4096) {
  const x = new BigInt64Array(32);
  x[10] = BigInt.asIntN(64, a0);
  x[11] = BigInt.asIntN(64, a1);
  const mem = new Uint8Array(65536);
  const view = new DataView(mem.buffer);
  let pc = 0;
  let steps = 0;
  const maxPc = instructions.length * 4;

  const u64 = (v) => BigInt.asUintN(64, v);
  const s64 = (v) => BigInt.asIntN(64, v);
  const s32ext = (v) => BigInt.asIntN(64, BigInt.asIntN(32, v));

  while (pc >= 0 && pc < maxPc && steps < 1000000) {
    steps++;
    const insn = instructions[pc >>> 2] >>> 0;
    const opcode = insn & 0x7f;
    const rd = (insn >>> 7) & 0x1f;
    const funct3 = (insn >>> 12) & 0x7;
    const rs1 = (insn >>> 15) & 0x1f;
    const rs2 = (insn >>> 20) & 0x1f;
    const funct7 = (insn >>> 25) & 0x7f;
    const immI = BigInt((insn | 0) >> 20);
    const immU = BigInt((insn & 0xfffff000) | 0);
    const immS_raw = ((insn >>> 25) << 5) | ((insn >>> 7) & 0x1f);
    const immS = BigInt((immS_raw << 20) >> 20);
    const immB_raw = (((insn >>> 31) & 1) << 12) | (((insn >>> 7) & 1) << 11) | (((insn >>> 25) & 0x3f) << 5) | (((insn >>> 8) & 0xf) << 1);
    const immB = (immB_raw << 19) >> 19;
    const immJ_raw = (((insn >>> 31) & 1) << 20) | (((insn >>> 12) & 0xff) << 12) | (((insn >>> 20) & 1) << 11) | (((insn >>> 21) & 0x3ff) << 1);
    const immJ = (immJ_raw << 11) >> 11;

    let nextPc = pc + 4;
    if (opcode === 0x37) { if (rd) x[rd] = immU; }
    else if (opcode === 0x17) { if (rd) x[rd] = s64(BigInt(pc) + immU); }
    else if (opcode === 0x6f) { if (rd) x[rd] = BigInt(nextPc); nextPc = pc + immJ; }
    else if (opcode === 0x67) {
      const target = Number(u64(x[rs1] + immI) & ~1n) | 0;
      if (rd) x[rd] = BigInt(nextPc);
      if (target === 0) return s64(x[10]);
      nextPc = target;
    } else if (opcode === 0x63) {
      let take = false;
      if (funct3 === 0) take = x[rs1] === x[rs2];
      else if (funct3 === 1) take = x[rs1] !== x[rs2];
      else if (funct3 === 4) take = x[rs1] < x[rs2];
      else if (funct3 === 5) take = x[rs1] >= x[rs2];
      else if (funct3 === 6) take = u64(x[rs1]) < u64(x[rs2]);
      else if (funct3 === 7) take = u64(x[rs1]) >= u64(x[rs2]);
      if (take) nextPc = pc + immB;
    } else if (opcode === 0x03) {
      const addr = Number(u64(x[rs1] + immI) & 0xffffffffn);
      const widths = [1, 2, 4, 8, 1, 2, 4];
      if (addr + widths[funct3] > memLimit) throw new Error('OOB_READ');
      let v = 0n;
      if (funct3 === 0) v = BigInt(view.getInt8(addr));
      else if (funct3 === 1) v = BigInt(view.getInt16(addr, true));
      else if (funct3 === 2) v = BigInt(view.getInt32(addr, true));
      else if (funct3 === 3) v = view.getBigInt64(addr, true);
      else if (funct3 === 4) v = BigInt(view.getUint8(addr));
      else if (funct3 === 5) v = BigInt(view.getUint16(addr, true));
      else if (funct3 === 6) v = BigInt(view.getUint32(addr, true));
      if (rd) x[rd] = v;
    } else if (opcode === 0x23) {
      const addr = Number(u64(x[rs1] + immS) & 0xffffffffn);
      const widths = [1, 2, 4, 8];
      if (addr + widths[funct3] > memLimit) throw new Error('OOB_WRITE');
      if (funct3 === 0) view.setUint8(addr, Number(x[rs2] & 0xffn));
      else if (funct3 === 1) view.setUint16(addr, Number(x[rs2] & 0xffffn), true);
      else if (funct3 === 2) view.setUint32(addr, Number(x[rs2] & 0xffffffffn), true);
      else if (funct3 === 3) view.setBigInt64(addr, x[rs2], true);
    } else if (opcode === 0x13) {
      const shamt = BigInt((insn >>> 20) & 0x3f);
      let v = 0n;
      if (funct3 === 0) v = s64(x[rs1] + immI);
      else if (funct3 === 2) v = x[rs1] < immI ? 1n : 0n;
      else if (funct3 === 3) v = u64(x[rs1]) < u64(immI) ? 1n : 0n;
      else if (funct3 === 4) v = x[rs1] ^ immI;
      else if (funct3 === 6) v = x[rs1] | immI;
      else if (funct3 === 7) v = x[rs1] & immI;
      else if (funct3 === 1) v = s64(x[rs1] << shamt);
      else if (funct3 === 5 && (insn >>> 26) === 0) v = s64(u64(x[rs1]) >> shamt);
      else if (funct3 === 5) v = s64(x[rs1] >> shamt);
      if (rd) x[rd] = v;
    } else if (opcode === 0x1b) {
      const a = Number(BigInt.asIntN(32, x[rs1])) | 0;
      const shamt5 = (insn >>> 20) & 0x1f;
      let v = 0;
      if (funct3 === 0) v = (a + Number(immI)) | 0;
      else if (funct3 === 1) v = a << shamt5;
      else if (funct3 === 5 && funct7 === 0) v = a >>> shamt5;
      else if (funct3 === 5) v = a >> shamt5;
      if (rd) x[rd] = s32ext(BigInt(v));
    } else if (opcode === 0x33) {
      let v = 0n;
      if (funct7 === 0x00) {
        if (funct3 === 0) v = s64(x[rs1] + x[rs2]);
        else if (funct3 === 1) v = s64(x[rs1] << (x[rs2] & 63n));
        else if (funct3 === 2) v = x[rs1] < x[rs2] ? 1n : 0n;
        else if (funct3 === 3) v = u64(x[rs1]) < u64(x[rs2]) ? 1n : 0n;
        else if (funct3 === 4) v = x[rs1] ^ x[rs2];
        else if (funct3 === 5) v = s64(u64(x[rs1]) >> (x[rs2] & 63n));
        else if (funct3 === 6) v = x[rs1] | x[rs2];
        else if (funct3 === 7) v = x[rs1] & x[rs2];
      } else if (funct7 === 0x20) {
        if (funct3 === 0) v = s64(x[rs1] - x[rs2]);
        else if (funct3 === 5) v = s64(x[rs1] >> (x[rs2] & 63n));
      } else if (funct7 === 0x01) {
        const a = x[rs1], b = x[rs2], ua = u64(a), ub = u64(b);
        const MIN = -9223372036854775808n;
        if (funct3 === 0) v = s64(a * b);
        else if (funct3 === 1) v = s64((a * b) >> 64n);
        else if (funct3 === 2) v = s64((a * ub) >> 64n);
        else if (funct3 === 3) v = s64((ua * ub) >> 64n);
        else if (funct3 === 4) v = b === 0n ? -1n : (a === MIN && b === -1n ? MIN : s64(a / b));
        else if (funct3 === 5) v = ub === 0n ? -1n : s64(ua / ub);
        else if (funct3 === 6) v = b === 0n ? a : (a === MIN && b === -1n ? 0n : s64(a % b));
        else if (funct3 === 7) v = ub === 0n ? a : s64(ua % ub);
      }
      if (rd) x[rd] = v;
    } else if (opcode === 0x3b) {
      const a = Number(BigInt.asIntN(32, x[rs1])) | 0;
      const b = Number(BigInt.asIntN(32, x[rs2])) | 0;
      let v = 0;
      if (funct7 === 0 && funct3 === 0) v = (a + b) | 0;
      else if (funct7 === 0x20 && funct3 === 0) v = (a - b) | 0;
      else if (funct7 === 0 && funct3 === 1) v = a << (b & 31);
      else if (funct7 === 0 && funct3 === 5) v = a >>> (b & 31);
      else if (funct7 === 0x20 && funct3 === 5) v = a >> (b & 31);
      if (rd) x[rd] = s32ext(BigInt(v));
    }
    x[0] = 0n;
    pc = nextPc;
  }
  return s64(x[10]);
}

const encR = (f7, rs2, rs1, f3, rd, op = 0x33) => ((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encI = (imm, rs1, f3, rd, op = 0x13) => (((imm & 0xfff) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encS = (imm, rs2, rs1, f3, op = 0x23) => ((((imm >>> 5) & 0x7f) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | ((imm & 0x1f) << 7) | op) >>> 0;
const encB = (imm, rs2, rs1, f3, op = 0x63) => ((((imm >>> 12) & 1) << 31) | (((imm >>> 5) & 0x3f) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (((imm >>> 1) & 0xf) << 8) | (((imm >>> 11) & 1) << 7) | op) >>> 0;
const encU = (imm20, rd, op = 0x37) => (((imm20 & 0xfffff) << 12) | (rd << 7) | op) >>> 0;

test('Phase 33.1: RV64I + M instruction coverage matrix has 57 supported instructions', () => {
  assert.equal(RV64_INSTRUCTION_COVERAGE.length, 57);
  assert.ok(RV64_INSTRUCTION_COVERAGE.every((e) => e.supported));
});

test('Phase 33.2: Differential verification of RV64I ALU, shifts, *W sign-ext, branches, and memory', async () => {
  // Program: loops x5 = a1 down to 0, stores/loads bytes/words/doublewords, tests SLT/SLTU/SRA/ADDW/SUBW/SRAW
  const prog = new Uint32Array([
    encU(0x12345, 6, 0x37),       // lui x6, 0x12345
    encI(0x100, 0, 0, 7),          // addi x7, x0, 256 (mem base)
    encS(0, 10, 7, 3),             // sd x10, 0(x7)
    encI(0, 7, 3, 8, 0x03),        // ld x8, 0(x7)
    encI(0, 7, 2, 9, 0x03),        // lw x9, 0(x7)
    encI(0, 7, 6, 12, 0x03),       // lwu x12, 0(x7)
    encR(0x00, 11, 10, 2, 13),     // slt x13, a0, a1
    encR(0x00, 11, 10, 3, 14),     // sltu x14, a0, a1
    encR(0x20, 11, 10, 0, 15, 0x3b), // subw x15, a0, a1
    encR(0x20, 11, 15, 5, 16),     // sra x16, x15, a1
    // Loop: sum i=1..5 using BLT
    encI(1, 0, 0, 17),             // addi x17, x0, 1
    encI(6, 0, 0, 18),             // addi x18, x0, 6
    encR(0x00, 17, 10, 0, 10),     // add x10, x10, x17
    encI(1, 17, 0, 17),            // addi x17, x17, 1
    encB(-8, 18, 17, 4),           // blt x17, x18, -8
    encR(0x00, 8, 10, 4, 10),      // xor x10, x10, x8
    encR(0x00, 16, 10, 0, 10),     // add x10, x10, x16
    encR(0x00, 13, 10, 0, 10),     // add x10, x10, x13
    encR(0x00, 14, 10, 0, 10),     // add x10, x10, x14
    encR(0x00, 12, 10, 0, 10),     // add x10, x10, x12
    encR(0x00, 6, 10, 0, 10),      // add x10, x10, x6
    0x00008067,                    // ret
  ]);

  const res = translateRv64ToWasm(prog);
  assert.equal(res.supported, true);
  assert.ok(res.wasmBytes && WebAssembly.validate(res.wasmBytes));

  const mod = await WebAssembly.compile(res.wasmBytes);
  const inst = await WebAssembly.instantiate(mod);

  const vectors = [
    [0n, 0n],
    [1n, 3n],
    [-5n, 2n],
    [0x7fffffffn, 1n],
    [-9223372036854775808n, 5n],
  ];
  for (const [a, b] of vectors) {
    assert.equal(inst.exports.run(a, b, 4096), runRv64Reference(prog, a, b, 4096));
  }

  // Bounds check test: memLimit=16 must trap on offset 256
  assert.throws(() => inst.exports.run(1n, 1n, 16));
});

test('Phase 33.3: Differential verification of RV64M (MUL/MULH/MULHSU/MULHU/DIV/DIVU/REM/REMU) edge cases', async () => {
  for (let funct3 = 0; funct3 <= 7; funct3++) {
    const prog = new Uint32Array([
      encR(0x01, 11, 10, funct3, 10), // M-ext op: x10 = op(x10, x11)
      0x00008067,
    ]);
    const res = translateRv64ToWasm(prog);
    assert.equal(res.supported, true, `M-ext funct3=${funct3} should be supported`);
    assert.ok(WebAssembly.validate(res.wasmBytes));
    const mod = await WebAssembly.compile(res.wasmBytes);
    const inst = await WebAssembly.instantiate(mod);

    const edgeCases = [
      [0n, 0n],
      [42n, 0n],                                   // divide by zero
      [-42n, 0n],                                  // negative divide by zero
      [-9223372036854775808n, -1n],                // INT64_MIN / -1 overflow
      [9223372036854775807n, -9223372036854775808n],
      [-1n, -1n],
      [123456789012345n, 9876543210n],
    ];
    for (const [a, b] of edgeCases) {
      assert.equal(
        inst.exports.run(a, b, 4096),
        runRv64Reference(prog, a, b, 4096),
        `Mismatch on funct3=${funct3} a=${a} b=${b}`
      );
    }
  }
});

test('Phase 33.4: Randomized seeded differential testing (200 trials) and unsupported opcode fallback', async () => {
  // Deterministic LCG PRNG
  let seed = 0x1337beef;
  const nextU32 = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed; };

  const ops = [
    encR(0x00, 11, 10, 0, 10), // ADD
    encR(0x20, 11, 10, 0, 10), // SUB
    encR(0x00, 11, 10, 4, 10), // XOR
    encR(0x00, 11, 10, 6, 10), // OR
    encR(0x00, 11, 10, 7, 10), // AND
    encR(0x01, 11, 10, 0, 10), // MUL
    encR(0x01, 11, 10, 4, 10), // DIV
    encR(0x01, 11, 10, 6, 10), // REM
    encR(0x00, 11, 10, 0, 10, 0x3b), // ADDW
    encR(0x20, 11, 10, 0, 10, 0x3b), // SUBW
    0x00008067,
  ];
  const prog = new Uint32Array(ops);
  const res = translateRv64ToWasm(prog);
  assert.equal(res.supported, true);
  const inst = await WebAssembly.instantiate(await WebAssembly.compile(res.wasmBytes));

  for (let i = 0; i < 200; i++) {
    const a = BigInt.asIntN(64, (BigInt(nextU32()) << 32n) | BigInt(nextU32()));
    const b = BigInt.asIntN(64, (BigInt(nextU32()) << 32n) | BigInt(nextU32()));
    assert.equal(inst.exports.run(a, b, 4096), runRv64Reference(prog, a, b, 4096), `Failed on seeded trial ${i}`);
  }

  // Unsupported ECALL must cleanly reject
  const ecall = translateRv64ToWasm(new Uint32Array([0x00000073]));
  assert.equal(ecall.supported, false);
  assert.equal(ecall.unsupportedOpcode, '0x73');
});
