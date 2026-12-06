import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DirectWasmExecutor } from '../../runtime/execution/DirectWasmExecutor.ts';
import { AotModuleRegistry } from '../../runtime/execution/AotModuleRegistry.ts';
import { ExecutionRouter } from '../../runtime/execution/ExecutionRouter.ts';
import { QuickWorkspace } from '../../runtime/execution/QuickWorkspace.ts';
import { ExecutionProfiler } from '../../runtime/performance/ExecutionProfiler.ts';

function sha256Hex(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function lebU(n) {
  const out = [];
  let v = n >>> 0;
  do { let b = v & 0x7f; v >>>= 7; if (v) b |= 0x80; out.push(b); } while (v);
  return out;
}
function wasmSec(id, payload) {
  return [id, ...lebU(payload.length), ...payload];
}
function wasmStr(s) {
  const b = [...Buffer.from(s)];
  return [...lebU(b.length), ...b];
}

// Minimal valid WASI module: exports memory (1 page) + _start() that writes "hello-wasm\n" to fd=1 via fd_write and calls proc_exit(0)
function buildWasiHelloModule() {
  const strBytes = [...Buffer.from('hello-wasm\n')];
  const typeSec = wasmSec(1, [
    0x03,
    0x60, 0x04, 0x7f, 0x7f, 0x7f, 0x7f, 0x01, 0x7f,
    0x60, 0x01, 0x7f, 0x00,
    0x60, 0x00, 0x00,
  ]);
  const importSec = wasmSec(2, [
    0x02,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('fd_write'), 0x00, 0x00,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('proc_exit'), 0x00, 0x01,
  ]);
  const funcSec = wasmSec(3, [0x01, 0x02]);
  const memSec = wasmSec(5, [0x01, 0x00, 0x01]);
  const exportSec = wasmSec(7, [
    0x02,
    ...wasmStr('memory'), 0x02, 0x00,
    ...wasmStr('_start'), 0x00, 0x02,
  ]);
  const body = [0x00, 0x41, 0x01, 0x41, 0x00, 0x41, 0x01, 0x41, 0x08, 0x10, 0x00, 0x1a, 0x41, 0x00, 0x10, 0x01, 0x0b];
  const codeSec = wasmSec(10, [0x01, ...lebU(body.length), ...body]);
  const dataSec = wasmSec(11, [
    0x02,
    0x00, 0x41, 0x00, 0x0b, 0x08, 0x10, 0x00, 0x00, 0x00, 0x0b, 0x00, 0x00, 0x00,
    0x00, 0x41, 0x10, 0x0b, strBytes.length, ...strBytes,
  ]);
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSec, ...importSec, ...funcSec, ...memSec, ...exportSec, ...codeSec, ...dataSec]);
}

// Module importing disallowed host module `unsafe_host.steal`
function buildDisallowedImportModule() {
  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
    0x02, 0x15, 0x01, 0x0b, ...Buffer.from('unsafe_host'), 0x05, ...Buffer.from('steal'), 0x00, 0x00,
    0x03, 0x02, 0x01, 0x00,
    0x07, 0x0a, 0x01, 0x06, ...Buffer.from('_start'), 0x00, 0x01,
    0x0a, 0x06, 0x01, 0x04, 0x00, 0x10, 0x00, 0x0b,
  ]);
}

// Reference RV32I/RV64I subset interpreter for differential testing against AotModuleRegistry
function runRiscvSubsetReference(instructions, a0, a1) {
  const x = new Int32Array(32);
  x[10] = a0 | 0;
  x[11] = a1 | 0;
  for (let i = 0; i < instructions.length; i++) {
    const insn = instructions[i] >>> 0;
    const opcode = insn & 0x7f;
    const rd = (insn >>> 7) & 0x1f;
    const funct3 = (insn >>> 12) & 0x7;
    const rs1 = (insn >>> 15) & 0x1f;
    const rs2 = (insn >>> 20) & 0x1f;
    const funct7 = (insn >>> 25) & 0x7f;
    const immI = (insn | 0) >> 20;
    let res = 0;
    if (opcode === 0x13) {
      if (funct3 === 0x0) res = (x[rs1] + immI) | 0;
      else if (funct3 === 0x4) res = x[rs1] ^ immI;
      else if (funct3 === 0x6) res = x[rs1] | immI;
      else if (funct3 === 0x7) res = x[rs1] & immI;
      else if (funct3 === 0x1) res = x[rs1] << rs2;
      else if (funct3 === 0x5) res = x[rs1] >>> rs2;
    } else if (opcode === 0x33) {
      if (funct3 === 0x0 && funct7 === 0x00) res = (x[rs1] + x[rs2]) | 0;
      else if (funct3 === 0x0 && funct7 === 0x20) res = (x[rs1] - x[rs2]) | 0;
      else if (funct3 === 0x4) res = x[rs1] ^ x[rs2];
      else if (funct3 === 0x6) res = x[rs1] | x[rs2];
      else if (funct3 === 0x7) res = x[rs1] & x[rs2];
      else if (funct3 === 0x1) res = x[rs1] << (x[rs2] & 31);
      else if (funct3 === 0x5) res = x[rs1] >>> (x[rs2] & 31);
    } else if (opcode === 0x67 && rd === 0 && rs1 === 1 && immI === 0) {
      return x[10] | 0;
    }
    if (rd !== 0) x[rd] = res | 0;
    x[0] = 0;
  }
  return x[10] | 0;
}

const encI = (imm, rs1, f3, rd, op = 0x13) => (((imm & 0xfff) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;
const encR = (f7, rs2, rs1, f3, rd, op = 0x33) => ((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | op) >>> 0;

test('Phase 32.1: DirectWasmExecutor runs valid WASI module and enforces import sandbox', async () => {
  const exec = new DirectWasmExecutor();
  const helloWasm = buildWasiHelloModule();
  const res = await exec.execute(helloWasm, { args: ['hello.wasm'], env: { MODE: 'direct' } }, 'hello-key');
  assert.equal(res.exitCode, 0);
  assert.equal(res.stdout, 'hello-wasm\n');
  assert.equal(res.processModel, 'browser-native-workspace');

  const badWasm = buildDisallowedImportModule();
  await assert.rejects(() => exec.execute(badWasm), /disallowed imports.*unsafe_host\.steal/i);
});

test('Phase 32.2: AotModuleRegistry RV-to-Wasm differential equivalence and unsupported-opcode rejection', async () => {
  const prog = new Uint32Array([
    encI(7, 10, 0, 10),         // addi x10, x10, 7
    encR(0x00, 11, 10, 0, 10),  // add  x10, x10, x11
    encI(2, 10, 1, 10),         // slli x10, x10, 2
    encR(0x20, 11, 10, 0, 10),  // sub  x10, x10, x11
    encR(0x00, 11, 10, 4, 10),  // xor  x10, x10, x11
    0x00008067,                 // ret (jalr x0, x1, 0)
  ]);

  const aot = AotModuleRegistry.translateRiscvSubsetToWasm(prog);
  assert.equal(aot.supported, true);
  assert.ok(aot.wasmBytes && WebAssembly.validate(aot.wasmBytes));

  const mod = await WebAssembly.compile(aot.wasmBytes);
  const inst = await WebAssembly.instantiate(mod);
  const vectors = [[10, 3], [0, 0], [-5, 12], [0x7fffffff, 1], [-100, -25]];
  for (const [a, b] of vectors) {
    assert.equal(inst.exports.run(a, b), runRiscvSubsetReference(prog, a, b));
  }

  // Unsupported ECALL must be rejected cleanly so router falls back to riscv-jit
  const ecallProg = new Uint32Array([encI(1, 10, 0, 10), 0x00000073]);
  const rejected = AotModuleRegistry.translateRiscvSubsetToWasm(ecallProg);
  assert.equal(rejected.supported, false);
  assert.equal(rejected.unsupportedOpcode, '0x73');
});

test('Phase 32.3: ExecutionRouter routes direct-wasm, aot-wasm, and enforces Linux riscv-jit fallback', async () => {
  const router = new ExecutionRouter();
  const helloWasm = buildWasiHelloModule();
  const helloSha = sha256Hex(helloWasm);

  const d1 = await router.route({
    schemaVersion: 1,
    appId: 'wasi-hello',
    binaryFormat: 'wasm-wasi',
    isa: 'wasm32',
    abi: 'wasi-preview1',
    sha256: helloSha,
    preferredTarget: 'direct-wasm',
    fallbackTarget: 'riscv-jit',
  }, helloWasm);
  assert.equal(d1.selectedTarget, 'direct-wasm');
  assert.equal(d1.integrityVerified, true);
  assert.equal(d1.fallbackUsed, false);

  // Linux ELF binary requesting direct-wasm MUST fall back to riscv-jit (never fake Linux process)
  const fakeElf = new Uint8Array([0x7f, 0x45, 0x4c, 0x46]);
  const d2 = await router.route({
    schemaVersion: 1,
    appId: 'konsole',
    binaryFormat: 'riscv64-elf',
    isa: 'riscv64',
    abi: 'linux-elf',
    sha256: sha256Hex(fakeElf),
    requiresLinuxKernelProcess: true,
    preferredTarget: 'direct-wasm',
    fallbackTarget: 'riscv-jit',
  }, fakeElf);
  assert.equal(d2.selectedTarget, 'riscv-jit');
  assert.equal(d2.fallbackUsed, true);

  // Tampered SHA-256 falls back
  const d3 = await router.route({
    schemaVersion: 1,
    appId: 'wasi-hello-tampered',
    binaryFormat: 'wasm-wasi',
    isa: 'wasm32',
    abi: 'wasi-preview1',
    sha256: '0'.repeat(64),
    preferredTarget: 'direct-wasm',
    fallbackTarget: 'riscv-jit',
  }, helloWasm);
  assert.equal(d3.integrityVerified, false);
  assert.equal(d3.fallbackUsed, true);
  assert.equal(d3.selectedTarget, 'riscv-jit');
});

test('Phase 32.4: QuickWorkspace executes Direct-Wasm tools independently in < 100ms', async () => {
  const ws = new QuickWorkspace();
  const helloWasm = buildWasiHelloModule();
  ws.registerTool({
    schemaVersion: 1,
    appId: 'quick-hello',
    binaryFormat: 'wasm-wasi',
    isa: 'wasm32',
    abi: 'wasi-preview1',
    sha256: sha256Hex(helloWasm),
    preferredTarget: 'direct-wasm',
    fallbackTarget: 'riscv-jit',
  }, helloWasm);

  const out = await ws.runTool('quick-hello');
  assert.equal(out.mode, 'quick-workspace');
  assert.equal(out.routing.selectedTarget, 'direct-wasm');
  assert.equal(out.result?.stdout, 'hello-wasm\n');
  assert.ok(out.timeToInteractiveMs < 100);
});

test('Phase 32.5: JIT bridge worker broadcast, word-wise jitcache diffing, and profiler telemetry', () => {
  const pubDir = path.resolve('apps/web/public');
  const linuxSrc = fs.readFileSync(path.join(pubDir, 'linux.js'), 'utf8');
  const workerSrc = fs.readFileSync(path.join(pubDir, 'linux-worker.js'), 'utf8');
  const jcSrc = fs.readFileSync(path.join(pubDir, 'jitcache.js'), 'utf8');

  assert.match(linuxSrc, /jit_module_push/);
  assert.match(linuxSrc, /dl_load_push/);
  assert.match(workerSrc, /jit_module_push:/);
  assert.match(workerSrc, /dl_load_push:/);
  assert.match(workerSrc, /new ArrayBuffer\(16 << 20\)/);
  assert.match(jcSrc, /new Uint32Array\(before\.buffer/);

  const profiler = new ExecutionProfiler();
  profiler.configure({ guestMemoryMB: 2048, workerCount: 7, samplingEnabled: false });
  profiler.markStartup('kernelCompileMs', 34);
  profiler.recordRouterExecution('direct-wasm');
  const snap = profiler.snapshot();
  assert.equal(snap.startup.kernelCompileMs, 34);
  assert.equal(snap.router.directWasmRuns, 1);
  assert.equal(snap.memory.guestMemoryMB, 2048);
});
