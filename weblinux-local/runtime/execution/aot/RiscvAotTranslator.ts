/**
 * Phase 33 — Expanded RV64I + M WebAssembly AOT Translator
 *
 * Translates verified RV64I + M instruction sequences into standalone WebAssembly (`i64` register file)
 * with:
 * - Full RV64I integer, shift, upper-immediate (`LUI`/`AUIPC`), branch (`BEQ/BNE/BLT/BGE/BLTU/BGEU`),
 *   jump (`JAL/JALR`), 32-bit word (`*W`), and bounds-checked load/store (`LB..SD`) support.
 * - Full RV64M (`MUL/MULH/MULHSU/MULHU/DIV/DIVU/REM/REMU`) with exact RISC-V div-by-zero and
 *   INT64_MIN / -1 overflow semantics (no Wasm trap on valid RISC-V division).
 * - Controlled rejection (`supported: false, unsupportedOpcode`) for any instruction outside the
 *   verified matrix (e.g., ECALL, FENCE, CSR, atomics, floating-point), triggering `riscv-jit` fallback.
 */

export interface InstructionCoverageEntry {
  name: string;
  family: 'RV64I-ALU' | 'RV64I-SHIFT' | 'RV64I-UPPER-CF' | 'RV64I-MEM' | 'RV64I-WORD' | 'RV64M';
  opcode: string;
  supported: boolean;
  lowering: string;
}

export const RV64_INSTRUCTION_COVERAGE: InstructionCoverageEntry[] = [
  // Stage A: Integer register
  { name: 'ADD', family: 'RV64I-ALU', opcode: '0x33/0/0x00', supported: true, lowering: 'i64.add' },
  { name: 'SUB', family: 'RV64I-ALU', opcode: '0x33/0/0x20', supported: true, lowering: 'i64.sub' },
  { name: 'SLT', family: 'RV64I-ALU', opcode: '0x33/2/0x00', supported: true, lowering: 'i64.lt_s -> i64.extend_i32_u' },
  { name: 'SLTU', family: 'RV64I-ALU', opcode: '0x33/3/0x00', supported: true, lowering: 'i64.lt_u -> i64.extend_i32_u' },
  { name: 'XOR', family: 'RV64I-ALU', opcode: '0x33/4/0x00', supported: true, lowering: 'i64.xor' },
  { name: 'OR', family: 'RV64I-ALU', opcode: '0x33/6/0x00', supported: true, lowering: 'i64.or' },
  { name: 'AND', family: 'RV64I-ALU', opcode: '0x33/7/0x00', supported: true, lowering: 'i64.and' },
  { name: 'ADDI', family: 'RV64I-ALU', opcode: '0x13/0', supported: true, lowering: 'i64.const(sext12) + i64.add' },
  { name: 'SLTI', family: 'RV64I-ALU', opcode: '0x13/2', supported: true, lowering: 'i64.lt_s -> i64.extend_i32_u' },
  { name: 'SLTIU', family: 'RV64I-ALU', opcode: '0x13/3', supported: true, lowering: 'i64.lt_u -> i64.extend_i32_u' },
  { name: 'XORI', family: 'RV64I-ALU', opcode: '0x13/4', supported: true, lowering: 'i64.xor' },
  { name: 'ORI', family: 'RV64I-ALU', opcode: '0x13/6', supported: true, lowering: 'i64.or' },
  { name: 'ANDI', family: 'RV64I-ALU', opcode: '0x13/7', supported: true, lowering: 'i64.and' },
  // Stage B: Shifts
  { name: 'SLL', family: 'RV64I-SHIFT', opcode: '0x33/1/0x00', supported: true, lowering: 'i64.and(63) + i64.shl' },
  { name: 'SRL', family: 'RV64I-SHIFT', opcode: '0x33/5/0x00', supported: true, lowering: 'i64.and(63) + i64.shr_u' },
  { name: 'SRA', family: 'RV64I-SHIFT', opcode: '0x33/5/0x20', supported: true, lowering: 'i64.and(63) + i64.shr_s' },
  { name: 'SLLI', family: 'RV64I-SHIFT', opcode: '0x13/1/0x00', supported: true, lowering: 'i64.shl(shamt6)' },
  { name: 'SRLI', family: 'RV64I-SHIFT', opcode: '0x13/5/0x00', supported: true, lowering: 'i64.shr_u(shamt6)' },
  { name: 'SRAI', family: 'RV64I-SHIFT', opcode: '0x13/5/0x10', supported: true, lowering: 'i64.shr_s(shamt6)' },
  // Stage C: Upper immediate & Control flow
  { name: 'LUI', family: 'RV64I-UPPER-CF', opcode: '0x37', supported: true, lowering: 'i64.const(sext32(imm20<<12))' },
  { name: 'AUIPC', family: 'RV64I-UPPER-CF', opcode: '0x17', supported: true, lowering: 'pc + sext32(imm20<<12)' },
  { name: 'JAL', family: 'RV64I-UPPER-CF', opcode: '0x6f', supported: true, lowering: 'rd=pc+4; pc=pc+immJ' },
  { name: 'JALR', family: 'RV64I-UPPER-CF', opcode: '0x67/0', supported: true, lowering: 't=pc+4; pc=(rs1+immI)&~1; rd=t' },
  { name: 'BEQ', family: 'RV64I-UPPER-CF', opcode: '0x63/0', supported: true, lowering: 'i64.eq -> pc+immB' },
  { name: 'BNE', family: 'RV64I-UPPER-CF', opcode: '0x63/1', supported: true, lowering: 'i64.ne -> pc+immB' },
  { name: 'BLT', family: 'RV64I-UPPER-CF', opcode: '0x63/4', supported: true, lowering: 'i64.lt_s -> pc+immB' },
  { name: 'BGE', family: 'RV64I-UPPER-CF', opcode: '0x63/5', supported: true, lowering: 'i64.ge_s -> pc+immB' },
  { name: 'BLTU', family: 'RV64I-UPPER-CF', opcode: '0x63/6', supported: true, lowering: 'i64.lt_u -> pc+immB' },
  { name: 'BGEU', family: 'RV64I-UPPER-CF', opcode: '0x63/7', supported: true, lowering: 'i64.ge_u -> pc+immB' },
  // Stage D: Loads & Stores (bounds-checked linear memory)
  { name: 'LB', family: 'RV64I-MEM', opcode: '0x03/0', supported: true, lowering: 'boundsCheck(1) + i64.load8_s' },
  { name: 'LH', family: 'RV64I-MEM', opcode: '0x03/1', supported: true, lowering: 'boundsCheck(2) + i64.load16_s' },
  { name: 'LW', family: 'RV64I-MEM', opcode: '0x03/2', supported: true, lowering: 'boundsCheck(4) + i64.load32_s' },
  { name: 'LD', family: 'RV64I-MEM', opcode: '0x03/3', supported: true, lowering: 'boundsCheck(8) + i64.load' },
  { name: 'LBU', family: 'RV64I-MEM', opcode: '0x03/4', supported: true, lowering: 'boundsCheck(1) + i64.load8_u' },
  { name: 'LHU', family: 'RV64I-MEM', opcode: '0x03/5', supported: true, lowering: 'boundsCheck(2) + i64.load16_u' },
  { name: 'LWU', family: 'RV64I-MEM', opcode: '0x03/6', supported: true, lowering: 'boundsCheck(4) + i64.load32_u' },
  { name: 'SB', family: 'RV64I-MEM', opcode: '0x23/0', supported: true, lowering: 'boundsCheck(1) + i64.store8' },
  { name: 'SH', family: 'RV64I-MEM', opcode: '0x23/1', supported: true, lowering: 'boundsCheck(2) + i64.store16' },
  { name: 'SW', family: 'RV64I-MEM', opcode: '0x23/2', supported: true, lowering: 'boundsCheck(4) + i64.store32' },
  { name: 'SD', family: 'RV64I-MEM', opcode: '0x23/3', supported: true, lowering: 'boundsCheck(8) + i64.store' },
  // Stage E: 32-bit word operations
  { name: 'ADDW', family: 'RV64I-WORD', opcode: '0x3b/0/0x00', supported: true, lowering: 'i32.add -> i64.extend_i32_s' },
  { name: 'SUBW', family: 'RV64I-WORD', opcode: '0x3b/0/0x20', supported: true, lowering: 'i32.sub -> i64.extend_i32_s' },
  { name: 'ADDIW', family: 'RV64I-WORD', opcode: '0x1b/0', supported: true, lowering: 'i32.add -> i64.extend_i32_s' },
  { name: 'SLLW', family: 'RV64I-WORD', opcode: '0x3b/1/0x00', supported: true, lowering: 'i32.shl -> i64.extend_i32_s' },
  { name: 'SRLW', family: 'RV64I-WORD', opcode: '0x3b/5/0x00', supported: true, lowering: 'i32.shr_u -> i64.extend_i32_s' },
  { name: 'SRAW', family: 'RV64I-WORD', opcode: '0x3b/5/0x20', supported: true, lowering: 'i32.shr_s -> i64.extend_i32_s' },
  { name: 'SLLIW', family: 'RV64I-WORD', opcode: '0x1b/1/0x00', supported: true, lowering: 'i32.shl(shamt5) -> i64.extend_i32_s' },
  { name: 'SRLIW', family: 'RV64I-WORD', opcode: '0x1b/5/0x00', supported: true, lowering: 'i32.shr_u(shamt5) -> i64.extend_i32_s' },
  { name: 'SRAIW', family: 'RV64I-WORD', opcode: '0x1b/5/0x20', supported: true, lowering: 'i32.shr_s(shamt5) -> i64.extend_i32_s' },
  // M Extension (64-bit)
  { name: 'MUL', family: 'RV64M', opcode: '0x33/0/0x01', supported: true, lowering: 'i64.mul' },
  { name: 'MULH', family: 'RV64M', opcode: '0x33/1/0x01', supported: true, lowering: '128-bit signed high-half helper' },
  { name: 'MULHSU', family: 'RV64M', opcode: '0x33/2/0x01', supported: true, lowering: '128-bit signed*unsigned high-half helper' },
  { name: 'MULHU', family: 'RV64M', opcode: '0x33/3/0x01', supported: true, lowering: '128-bit unsigned high-half helper' },
  { name: 'DIV', family: 'RV64M', opcode: '0x33/4/0x01', supported: true, lowering: 'safe signed div (0->-1, MIN/-1->MIN)' },
  { name: 'DIVU', family: 'RV64M', opcode: '0x33/5/0x01', supported: true, lowering: 'safe unsigned div (0->-1)' },
  { name: 'REM', family: 'RV64M', opcode: '0x33/6/0x01', supported: true, lowering: 'safe signed rem (0->a, MIN/-1->0)' },
  { name: 'REMU', family: 'RV64M', opcode: '0x33/7/0x01', supported: true, lowering: 'safe unsigned rem (0->a)' },
];

export interface Rv64AotTranslationResult {
  supported: boolean;
  wasmBytes?: Uint8Array;
  unsupportedOpcode?: string;
  instructionCount: number;
  translateMs: number;
}

function lebU(value: number): number[] {
  const out: number[] = [];
  let v = value >>> 0;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v) b |= 0x80;
    out.push(b);
  } while (v);
  return out;
}

function lebS64(value: bigint): number[] {
  const out: number[] = [];
  let v = BigInt.asIntN(64, value);
  let more = true;
  while (more) {
    const byte = Number(v & 0x7fn);
    v >>= 7n;
    if ((v === 0n && (byte & 0x40) === 0) || (v === -1n && (byte & 0x40) !== 0)) {
      more = false;
      out.push(byte);
    } else {
      out.push(byte | 0x80);
    }
  }
  return out;
}

function lebS32(value: number): number[] {
  return lebS64(BigInt(value | 0));
}

function wasmSec(id: number, payload: number[]): number[] {
  return [id, ...lebU(payload.length), ...payload];
}

function wasmStr(s: string): number[] {
  const bytes = Array.from(new TextEncoder().encode(s));
  return [...lebU(bytes.length), ...bytes];
}

function sext(val: number, bits: number): bigint {
  const shift = BigInt(64 - bits);
  return (BigInt(val >>> 0) << shift) >> shift;
}

/**
 * Translates an RV64I + M instruction array (starting at PC=0, step=4 bytes) into a
 * self-contained WebAssembly module exporting:
 *   - `memory`: 1-page (64 KiB) guest memory
 *   - `run(a0: i64, a1: i64, memLimit: i32) -> i64`
 *     Convention: `JALR x0, x1, 0` when `x1 == 0` (initial return address) exits cleanly
 *     and returns `x10 (a0)`. Out-of-bounds memory access traps via `unreachable`.
 */
export function translateRv64ToWasm(instructions: Uint32Array): Rv64AotTranslationResult {
  const t0 = performance.now();
  const n = instructions.length;

  // Local layout for func 0 `run(param 0: i64 a0, param 1: i64 a1, param 2: i32 memLimit)`:
  // locals 3..34  -> x0..x31 (i64)
  // local  35     -> pc (i32, byte offset)
  // local  36     -> tmp0 (i64)
  // local  37     -> tmp1 (i64)
  // local  38     -> addr (i32)
  // local  39     -> steps (i32)
  const REG_BASE = 3;
  const PC = 35;
  const TMP0 = 36;
  const TMP1 = 37;
  const ADDR = 38;
  const STEPS = 39;

  const regLoc = (r: number) => REG_BASE + (r & 31);
  const emitGetReg = (out: number[], r: number) => {
    if ((r & 31) === 0) out.push(0x42, 0x00); // i64.const 0
    else out.push(0x20, regLoc(r));
  };
  const emitSetReg = (out: number[], r: number) => {
    if ((r & 31) === 0) out.push(0x1a); // drop
    else out.push(0x21, regLoc(r));
  };
  const emitBoundsCheck = (out: number[], rs1: number, immI: number, width: number) => {
    // addr = i32.wrap_i64(rs1 + sext(immI))
    emitGetReg(out, rs1);
    out.push(0x42, ...lebS64(BigInt(immI)), 0x7c); // i64.add
    out.push(0xa7, 0x22, ADDR); // i32.wrap_i64, local.tee ADDR
    // if (addr <u 0 || addr + width >u memLimit) unreachable
    out.push(0x41, ...lebS32(width), 0x6a); // addr + width
    out.push(0x20, 0x02, 0x4b); // i32.gt_u(addr+width, memLimit)
    out.push(0x20, ADDR, 0x20, 0x02, 0x4b, 0x72); // (addr >u memLimit) || ...
    out.push(0x04, 0x40, 0x00, 0x0b); // if void { unreachable }
  };

  // Pre-compile each instruction into a Wasm block branch
  const insnBodies: number[][] = [];

  for (let idx = 0; idx < n; idx++) {
    const insn = instructions[idx] >>> 0;
    const pcByte = idx * 4;
    const nextPc = pcByte + 4;
    const opcode = insn & 0x7f;
    const rd = (insn >>> 7) & 0x1f;
    const funct3 = (insn >>> 12) & 0x7;
    const rs1 = (insn >>> 15) & 0x1f;
    const rs2 = (insn >>> 20) & 0x1f;
    const funct7 = (insn >>> 25) & 0x7f;
    const immI = (insn | 0) >> 20;
    const immU = (insn & 0xfffff000) | 0;
    const immS = (((insn >>> 25) << 5) | ((insn >>> 7) & 0x1f));
    const immS_s = (immS << 20) >> 20;
    const immB_raw =
      (((insn >>> 31) & 1) << 12) |
      (((insn >>> 7) & 1) << 11) |
      (((insn >>> 25) & 0x3f) << 5) |
      (((insn >>> 8) & 0xf) << 1);
    const immB = (immB_raw << 19) >> 19;
    const immJ_raw =
      (((insn >>> 31) & 1) << 20) |
      (((insn >>> 12) & 0xff) << 12) |
      (((insn >>> 20) & 1) << 11) |
      (((insn >>> 21) & 0x3ff) << 1);
    const immJ = (immJ_raw << 11) >> 11;

    const b: number[] = [];
    let defaultAdvance = true;

    if (opcode === 0x37) {
      // LUI
      b.push(0x42, ...lebS64(BigInt(immU)));
      emitSetReg(b, rd);
    } else if (opcode === 0x17) {
      // AUIPC
      b.push(0x42, ...lebS64(BigInt(pcByte) + BigInt(immU)));
      emitSetReg(b, rd);
    } else if (opcode === 0x6f) {
      // JAL
      b.push(0x42, ...lebS64(BigInt(nextPc)));
      emitSetReg(b, rd);
      b.push(0x41, ...lebS32(pcByte + immJ), 0x21, PC);
      defaultAdvance = false;
    } else if (opcode === 0x67 && funct3 === 0) {
      // JALR
      emitGetReg(b, rs1);
      b.push(0x42, ...lebS64(BigInt(immI)), 0x7c); // rs1 + immI
      b.push(0x42, ...lebS64(-2n), 0x83, 0xa7, 0x21, ADDR); // & ~1 -> i32 ADDR
      b.push(0x42, ...lebS64(BigInt(nextPc)));
      emitSetReg(b, rd);
      // If target == 0 (return to sentinel ra=0), return a0!
      b.push(0x20, ADDR, 0x45, 0x04, 0x40, 0x20, regLoc(10), 0x0f, 0x0b);
      b.push(0x20, ADDR, 0x21, PC);
      defaultAdvance = false;
    } else if (opcode === 0x63) {
      // Branches
      emitGetReg(b, rs1);
      emitGetReg(b, rs2);
      if (funct3 === 0) b.push(0x51); // i64.eq
      else if (funct3 === 1) b.push(0x52); // i64.ne
      else if (funct3 === 4) b.push(0x53); // i64.lt_s
      else if (funct3 === 5) b.push(0x57); // i64.ge_s
      else if (funct3 === 6) b.push(0x54); // i64.lt_u
      else if (funct3 === 7) b.push(0x58); // i64.ge_u
      else return { supported: false, unsupportedOpcode: `BRANCH funct3=${funct3}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      b.push(0x04, 0x7f, 0x41, ...lebS32(pcByte + immB), 0x05, 0x41, ...lebS32(nextPc), 0x0b, 0x21, PC);
      defaultAdvance = false;
    } else if (opcode === 0x03) {
      // Loads
      const widths = [1, 2, 4, 8, 1, 2, 4];
      const loadOps = [0x30, 0x32, 0x34, 0x29, 0x31, 0x33, 0x35]; // i64.load8_s, 16_s, 32_s, 64, 8_u, 16_u, 32_u
      if (funct3 > 6) return { supported: false, unsupportedOpcode: `LOAD funct3=${funct3}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      emitBoundsCheck(b, rs1, immI, widths[funct3]);
      b.push(0x20, ADDR, loadOps[funct3], 0x00, 0x00);
      emitSetReg(b, rd);
    } else if (opcode === 0x23) {
      // Stores
      const widths = [1, 2, 4, 8];
      const storeOps = [0x3c, 0x3d, 0x3e, 0x37]; // i64.store8, 16, 32, 64
      if (funct3 > 3) return { supported: false, unsupportedOpcode: `STORE funct3=${funct3}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      emitBoundsCheck(b, rs1, immS_s, widths[funct3]);
      b.push(0x20, ADDR);
      emitGetReg(b, rs2);
      b.push(storeOps[funct3], 0x00, 0x00);
    } else if (opcode === 0x13) {
      // OP-IMM (64-bit)
      const shamt6 = (insn >>> 20) & 0x3f;
      const top6 = insn >>> 26;
      emitGetReg(b, rs1);
      if (funct3 === 0) b.push(0x42, ...lebS64(BigInt(immI)), 0x7c); // ADDI
      else if (funct3 === 2) b.push(0x42, ...lebS64(BigInt(immI)), 0x53, 0xad); // SLTI
      else if (funct3 === 3) b.push(0x42, ...lebS64(BigInt(immI)), 0x54, 0xad); // SLTIU
      else if (funct3 === 4) b.push(0x42, ...lebS64(BigInt(immI)), 0x85); // XORI
      else if (funct3 === 6) b.push(0x42, ...lebS64(BigInt(immI)), 0x84); // ORI
      else if (funct3 === 7) b.push(0x42, ...lebS64(BigInt(immI)), 0x83); // ANDI
      else if (funct3 === 1 && top6 === 0) b.push(0x42, ...lebS64(BigInt(shamt6)), 0x86); // SLLI
      else if (funct3 === 5 && top6 === 0) b.push(0x42, ...lebS64(BigInt(shamt6)), 0x88); // SRLI
      else if (funct3 === 5 && top6 === 0x10) b.push(0x42, ...lebS64(BigInt(shamt6)), 0x87); // SRAI
      else return { supported: false, unsupportedOpcode: `OP-IMM funct3=${funct3} top6=${top6}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      emitSetReg(b, rd);
    } else if (opcode === 0x1b) {
      // OP-IMM-32 (*W)
      const shamt5 = (insn >>> 20) & 0x1f;
      emitGetReg(b, rs1);
      b.push(0xa7); // i32.wrap_i64
      if (funct3 === 0) b.push(0x41, ...lebS32(immI), 0x6a); // ADDIW
      else if (funct3 === 1 && funct7 === 0x00) b.push(0x41, ...lebS32(shamt5), 0x74); // SLLIW
      else if (funct3 === 5 && funct7 === 0x00) b.push(0x41, ...lebS32(shamt5), 0x76); // SRLIW
      else if (funct3 === 5 && funct7 === 0x20) b.push(0x41, ...lebS32(shamt5), 0x75); // SRAIW
      else return { supported: false, unsupportedOpcode: `OP-IMM-32 funct3=${funct3}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      b.push(0xac); // i64.extend_i32_s
      emitSetReg(b, rd);
    } else if (opcode === 0x33) {
      // OP (64-bit I + M)
      emitGetReg(b, rs1);
      emitGetReg(b, rs2);
      if (funct7 === 0x00) {
        if (funct3 === 0) b.push(0x7c); // ADD
        else if (funct3 === 1) b.push(0x42, 0x3f, 0x83, 0x86); // SLL
        else if (funct3 === 2) b.push(0x53, 0xad); // SLT
        else if (funct3 === 3) b.push(0x54, 0xad); // SLTU
        else if (funct3 === 4) b.push(0x85); // XOR
        else if (funct3 === 5) b.push(0x42, 0x3f, 0x83, 0x88); // SRL
        else if (funct3 === 6) b.push(0x84); // OR
        else if (funct3 === 7) b.push(0x83); // AND
      } else if (funct7 === 0x20) {
        if (funct3 === 0) b.push(0x7d); // SUB
        else if (funct3 === 5) b.push(0x42, 0x3f, 0x83, 0x87); // SRA
        else return { supported: false, unsupportedOpcode: `OP f3=${funct3} f7=0x20`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      } else if (funct7 === 0x01) {
        // M extension
        if (funct3 === 0) b.push(0x7e); // MUL
        else if (funct3 === 1) b.push(0x10, 0x01); // call mulh
        else if (funct3 === 2) b.push(0x10, 0x02); // call mulhsu
        else if (funct3 === 3) b.push(0x10, 0x03); // call mulhu
        else if (funct3 === 4) b.push(0x10, 0x04); // call div_s
        else if (funct3 === 5) b.push(0x10, 0x05); // call div_u
        else if (funct3 === 6) b.push(0x10, 0x06); // call rem_s
        else if (funct3 === 7) b.push(0x10, 0x07); // call rem_u
      } else {
        return { supported: false, unsupportedOpcode: `OP f3=${funct3} f7=0x${funct7.toString(16)}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      }
      emitSetReg(b, rd);
    } else if (opcode === 0x3b) {
      // OP-32 (*W)
      emitGetReg(b, rs1);
      b.push(0xa7);
      emitGetReg(b, rs2);
      b.push(0xa7);
      if (funct7 === 0x00 && funct3 === 0) b.push(0x6a); // ADDW
      else if (funct7 === 0x20 && funct3 === 0) b.push(0x6b); // SUBW
      else if (funct7 === 0x00 && funct3 === 1) b.push(0x74); // SLLW
      else if (funct7 === 0x00 && funct3 === 5) b.push(0x76); // SRLW
      else if (funct7 === 0x20 && funct3 === 5) b.push(0x75); // SRAW
      else return { supported: false, unsupportedOpcode: `OP-32 f3=${funct3} f7=0x${funct7.toString(16)}`, instructionCount: idx, translateMs: Number((performance.now() - t0).toFixed(3)) };
      b.push(0xac); // i64.extend_i32_s
      emitSetReg(b, rd);
    } else {
      return {
        supported: false,
        unsupportedOpcode: `0x${opcode.toString(16)}`,
        instructionCount: idx,
        translateMs: Number((performance.now() - t0).toFixed(3)),
      };
    }

    if (defaultAdvance) {
      b.push(0x41, ...lebS32(nextPc), 0x21, PC);
    }
    insnBodies.push(b);
  }

  // Helper functions for M-extension:
  // func 1: mulh(i64, i64)->i64, func 2: mulhsu, func 3: mulhu, func 4: div_s, func 5: div_u, func 6: rem_s, func 7: rem_u
  // Unsigned 128-bit high-half: (a_lo*b_lo >> 32) + a_lo*b_hi + a_hi*b_lo ...
  const mulhuBody = [
    0x01, 0x06, 0x7e, // 6 x i64 locals: 2=a0,3=a1,4=b0,5=b1,6=mid,7=t
    0x20, 0x00, 0x42, ...lebS64(0xffffffffn), 0x83, 0x21, 0x02, // a0 = a & 0xffffffff
    0x20, 0x00, 0x42, 0x20, 0x88, 0x21, 0x03, // a1 = a >>> 32
    0x20, 0x01, 0x42, ...lebS64(0xffffffffn), 0x83, 0x21, 0x04, // b0 = b & 0xffffffff
    0x20, 0x01, 0x42, 0x20, 0x88, 0x21, 0x05, // b1 = b >>> 32
    0x20, 0x02, 0x20, 0x04, 0x7e, 0x42, 0x20, 0x88, // (a0*b0) >>> 32
    0x20, 0x03, 0x20, 0x04, 0x7e, 0x7c, 0x21, 0x06, // mid = (a0*b0>>>32) + a1*b0
    0x20, 0x02, 0x20, 0x05, 0x7e, 0x20, 0x06, 0x42, ...lebS64(0xffffffffn), 0x83, 0x7c, 0x21, 0x07, // t = a0*b1 + (mid & 0xffffffff)
    0x20, 0x03, 0x20, 0x05, 0x7e, // a1*b1
    0x20, 0x06, 0x42, 0x20, 0x88, 0x7c, // + (mid >>> 32)
    0x20, 0x07, 0x42, 0x20, 0x88, 0x7c, // + (t >>> 32)
    0x0b,
  ];
  // mulh(a, b) = mulhu(a, b) - (a < 0 ? b : 0) - (b < 0 ? a : 0)
  const mulhBody = [
    0x00,
    0x20, 0x00, 0x20, 0x01, 0x10, 0x03, // mulhu(a, b)
    0x20, 0x00, 0x42, 0x00, 0x53, 0x04, 0x7e, 0x20, 0x01, 0x05, 0x42, 0x00, 0x0b, 0x7d,
    0x20, 0x01, 0x42, 0x00, 0x53, 0x04, 0x7e, 0x20, 0x00, 0x05, 0x42, 0x00, 0x0b, 0x7d,
    0x0b,
  ];
  // mulhsu(a, b) = mulhu(a, b) - (a < 0 ? b : 0)
  const mulhsuBody = [
    0x00,
    0x20, 0x00, 0x20, 0x01, 0x10, 0x03,
    0x20, 0x00, 0x42, 0x00, 0x53, 0x04, 0x7e, 0x20, 0x01, 0x05, 0x42, 0x00, 0x0b, 0x7d,
    0x0b,
  ];
  const MIN64 = -9223372036854775808n;
  // div_s(a, b)
  const divSBody = [
    0x00,
    0x20, 0x01, 0x42, 0x00, 0x51, 0x04, 0x7e, 0x42, ...lebS64(-1n), 0x05,
    0x20, 0x00, 0x42, ...lebS64(MIN64), 0x51, 0x20, 0x01, 0x42, ...lebS64(-1n), 0x51, 0x71,
    0x04, 0x7e, 0x42, ...lebS64(MIN64), 0x05, 0x20, 0x00, 0x20, 0x01, 0x7f, 0x0b, 0x0b, 0x0b,
  ];
  // div_u(a, b)
  const divUBody = [
    0x00,
    0x20, 0x01, 0x42, 0x00, 0x51, 0x04, 0x7e, 0x42, ...lebS64(-1n), 0x05, 0x20, 0x00, 0x20, 0x01, 0x80, 0x0b, 0x0b,
  ];
  // rem_s(a, b)
  const remSBody = [
    0x00,
    0x20, 0x01, 0x42, 0x00, 0x51, 0x04, 0x7e, 0x20, 0x00, 0x05,
    0x20, 0x00, 0x42, ...lebS64(MIN64), 0x51, 0x20, 0x01, 0x42, ...lebS64(-1n), 0x51, 0x71,
    0x04, 0x7e, 0x42, 0x00, 0x05, 0x20, 0x00, 0x20, 0x01, 0x81, 0x0b, 0x0b, 0x0b,
  ];
  // rem_u(a, b)
  const remUBody = [
    0x00,
    0x20, 0x01, 0x42, 0x00, 0x51, 0x04, 0x7e, 0x20, 0x00, 0x05, 0x20, 0x00, 0x20, 0x01, 0x82, 0x0b, 0x0b,
  ];

  // Build PC-dispatch loop for func 0:
  // loop $dispatch:
  //   if (pc >=u n*4 || steps >= 1000000) return x10
  //   block $exit_case {
  //     block $case_n-1 { ... block $case_0 {
  //       br_table 0 1 ... n-1 n (pc >> 2)
  //     } insn_0; br $dispatch } ... insn_n-1; br $dispatch }
  //   }
  // end loop
  const dispatch: number[] = [];
  // Nested blocks: n+1 blocks (0..n-1 are cases, n is default exit)
  for (let i = 0; i < n + 1; i++) dispatch.push(0x02, 0x40);
  dispatch.push(0x20, PC, 0x41, 0x02, 0x76); // (pc >>> 2)
  dispatch.push(0x0e, ...lebU(n)); // br_table with n targets + 1 default
  for (let i = 0; i < n; i++) dispatch.push(...lebU(i));
  dispatch.push(...lebU(n)); // default -> outermost exit block
  dispatch.push(0x0b); // end innermost block -> case 0 falls here
  for (let i = 0; i < n; i++) {
    dispatch.push(...insnBodies[i]);
    // br to loop $dispatch (depth = n - i)
    dispatch.push(0x0c, ...lebU(n - i));
    dispatch.push(0x0b); // end block
  }

  const runBody = [
    0x02, // 2 local decls
    ...lebU(35), 0x7e, // 35 x i64 (x0..x31, tmp0, tmp1) -> locals 3..37 (wait: PC is i32!)
    ...lebU(3), 0x7f,  // Wait: let's keep exact indices: 32+2=34 i64s? Let's make locals: 32 i64 (3..34), 1 i32 PC (35), 2 i64 (36..37), 2 i32 (38..39)!
  ];
  // Re-build exact local decls matching REG_BASE=3, PC=35, TMP0=36, TMP1=37, ADDR=38, STEPS=39:
  const runBodyFixed = [
    0x04,
    ...lebU(32), 0x7e, // 3..34: x0..x31
    0x01, 0x7f,        // 35: PC (i32)
    0x02, 0x7e,        // 36..37: TMP0, TMP1 (i64)
    0x02, 0x7f,        // 38..39: ADDR, STEPS (i32)
    // x10 = a0 (param 0), x11 = a1 (param 1)
    0x20, 0x00, 0x21, regLoc(10),
    0x20, 0x01, 0x21, regLoc(11),
    0x03, 0x40, // loop $dispatch
      // if (pc >=u n*4 || steps >= 1000000) return x10
      0x20, PC, 0x41, ...lebS32(n * 4), 0x4f, // pc >=u n*4
      0x20, STEPS, 0x41, ...lebS32(1000000), 0x4e, // steps >= 1000000
      0x72, // or
      0x04, 0x40, 0x20, regLoc(10), 0x0f, 0x0b,
      0x20, STEPS, 0x41, 0x01, 0x6a, 0x21, STEPS, // steps++
      ...dispatch,
    0x0b, // end loop
    0x20, regLoc(10), 0x0b, // return x10
  ];
  void runBody;

  const typeSec = wasmSec(1, [
    0x02,
    0x60, 0x03, 0x7e, 0x7e, 0x7f, 0x01, 0x7e, // type 0: (i64, i64, i32) -> i64
    0x60, 0x02, 0x7e, 0x7e, 0x01, 0x7e,       // type 1: (i64, i64) -> i64
  ]);
  const funcSec = wasmSec(3, [0x08, 0x00, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01, 0x01]);
  const memSec = wasmSec(5, [0x01, 0x00, 0x01]); // 1 page (64 KiB)
  const exportSec = wasmSec(7, [
    0x02,
    ...wasmStr('memory'), 0x02, 0x00,
    ...wasmStr('run'), 0x00, 0x00,
  ]);
  const bodies = [runBodyFixed, mulhBody, mulhsuBody, mulhuBody, divSBody, divUBody, remSBody, remUBody];
  const codeSec = wasmSec(10, [
    ...lebU(bodies.length),
    ...bodies.flatMap((bd) => [...lebU(bd.length), ...bd]),
  ]);

  const wasmBytes = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...typeSec, ...funcSec, ...memSec, ...exportSec, ...codeSec,
  ]);

  return {
    supported: true,
    wasmBytes,
    instructionCount: n,
    translateMs: Number((performance.now() - t0).toFixed(3)),
  };
}
