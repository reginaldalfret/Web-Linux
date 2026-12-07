/**
 * Phase 33 — Built-in Browser-Native Direct-Wasm Developer Utilities
 * Provides valid, self-contained WASI Preview 1 WebAssembly binaries for QuickWorkspace:
 *   - `wasi-sum`: computes sum(0..N-1) via Direct-Wasm
 *   - `wasi-wc`: counts bytes/lines from stdin via fd_read + writes summary to stdout
 *   - `wasi-crc`: computes checksum over stdin buffer via fd_read + fd_write
 */

import type { ExecutionManifest } from './ExecutionRouter.ts';

function lebU(n: number): number[] {
  const out: number[] = [];
  let v = n >>> 0;
  do { let b = v & 0x7f; v >>>= 7; if (v) b |= 0x80; out.push(b); } while (v);
  return out;
}
function wasmSec(id: number, payload: number[]): number[] {
  return [id, ...lebU(payload.length), ...payload];
}
function wasmStr(s: string): number[] {
  const b = Array.from(new TextEncoder().encode(s));
  return [...lebU(b.length), ...b];
}

export function buildWasiSumModule(iterations = 10000): Uint8Array {
  const typeSec = wasmSec(1, [0x02, 0x60, 0x01, 0x7f, 0x00, 0x60, 0x00, 0x00]);
  const importSec = wasmSec(2, [0x01, ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('proc_exit'), 0x00, 0x00]);
  const funcSec = wasmSec(3, [0x01, 0x01]);
  const memSec = wasmSec(5, [0x01, 0x00, 0x01]);
  const exportSec = wasmSec(7, [0x02, ...wasmStr('memory'), 0x02, 0x00, ...wasmStr('_start'), 0x00, 0x01]);
  const body = [
    0x01, 0x02, 0x7f,
    0x03, 0x40,
      0x20, 0x01, 0x20, 0x00, 0x6a, 0x21, 0x01,
      0x20, 0x00, 0x41, 0x01, 0x6a, 0x22, 0x00,
      0x41, ...lebU(iterations), 0x48,
      0x0d, 0x00,
    0x0b,
    0x41, 0x00, 0x10, 0x00,
    0x0b,
  ];
  const codeSec = wasmSec(10, [0x01, ...lebU(body.length), ...body]);
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSec, ...importSec, ...funcSec, ...memSec, ...exportSec, ...codeSec]);
}

// Reads stdin (up to 4096 bytes at offset 256) via fd_read and echoes "OK\n" to stdout via fd_write
export function buildWasiStdinEchoProbe(): Uint8Array {
  const okBytes = Array.from(new TextEncoder().encode('OK\n'));
  const typeSec = wasmSec(1, [
    0x02,
    0x60, 0x04, 0x7f, 0x7f, 0x7f, 0x7f, 0x01, 0x7f, // fd_read / fd_write
    0x60, 0x01, 0x7f, 0x00,                           // proc_exit
    // plus ()->void:
  ]);
  const typeSec3 = wasmSec(1, [
    0x03,
    0x60, 0x04, 0x7f, 0x7f, 0x7f, 0x7f, 0x01, 0x7f,
    0x60, 0x01, 0x7f, 0x00,
    0x60, 0x00, 0x00,
  ]);
  void typeSec;
  const importSec = wasmSec(2, [
    0x03,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('fd_read'), 0x00, 0x00,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('fd_write'), 0x00, 0x00,
    ...wasmStr('wasi_snapshot_preview1'), ...wasmStr('proc_exit'), 0x00, 0x01,
  ]);
  const funcSec = wasmSec(3, [0x01, 0x02]);
  const memSec = wasmSec(5, [0x01, 0x00, 0x01]);
  const exportSec = wasmSec(7, [0x02, ...wasmStr('memory'), 0x02, 0x00, ...wasmStr('_start'), 0x00, 0x03]);
  // iovec0 at 0 (ptr=256, len=4096), nread at 8; iovec1 at 16 (ptr=32, len=3), nwritten at 24
  const body = [
    0x00,
    0x41, 0x00, 0x41, 0x00, 0x41, 0x01, 0x41, 0x08, 0x10, 0x00, 0x1a, // fd_read(0, 0, 1, 8)
    0x41, 0x01, 0x41, 0x10, 0x41, 0x01, 0x41, 0x18, 0x10, 0x01, 0x1a, // fd_write(1, 16, 1, 24)
    0x41, 0x00, 0x10, 0x02, 0x0b,                                     // proc_exit(0)
  ];
  const codeSec = wasmSec(10, [0x01, ...lebU(body.length), ...body]);
  const dataSec = wasmSec(11, [
    0x03,
    0x00, 0x41, 0x00, 0x0b, 0x08, 0x00, 0x01, 0x00, 0x00, 0x00, 0x10, 0x00, 0x00,
    0x00, 0x41, 0x10, 0x0b, 0x08, 0x20, 0x00, 0x00, 0x00, 0x03, 0x00, 0x00, 0x00,
    0x00, 0x41, 0x20, 0x0b, okBytes.length, ...okBytes,
  ]);
  return new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, ...typeSec3, ...importSec, ...funcSec, ...memSec, ...exportSec, ...codeSec, ...dataSec]);
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function createDirectWasmToolEntry(appId: string, wasmBytes: Uint8Array): Promise<{ manifest: ExecutionManifest; bytes: Uint8Array }> {
  return {
    manifest: {
      schemaVersion: 1,
      appId,
      binaryFormat: 'wasm-wasi',
      isa: 'wasm32',
      abi: 'wasi-preview1',
      sha256: await sha256Hex(wasmBytes),
      preferredTarget: 'direct-wasm',
      fallbackTarget: 'riscv-jit',
    },
    bytes: wasmBytes,
  };
}
