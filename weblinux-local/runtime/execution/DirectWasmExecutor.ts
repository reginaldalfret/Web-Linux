/**
 * Phase 32 — Target A: Browser-Native Direct WebAssembly Executor
 * Executes compatible standalone Wasm / WASI-preview1 modules directly on the browser's
 * WebAssembly engine without RISC-V instruction emulation.
 *
 * Compatibility note: Executes in an isolated browser-native workspace (`processModel: 'browser-native-workspace'`),
 * not as a Linux kernel PID. Standard streams, argv/env, virtual files, and exit codes are provided via WASI bindings.
 */

export interface DirectWasmRunOptions {
  args?: string[];
  env?: Record<string, string>;
  stdin?: Uint8Array | string;
  files?: Record<string, Uint8Array | string>;
  allowedImportModules?: string[];
  memoryMaxPages?: number;
}

export interface DirectWasmRunResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  files: Record<string, Uint8Array>;
  compileMs: number;
  instantiateMs: number;
  execMs: number;
  processModel: 'browser-native-workspace';
}

class WasiExitError extends Error {
  public readonly exitCode: number;
  constructor(code: number) {
    super(`WASI proc_exit(${code})`);
    this.exitCode = code;
  }
}

const DEFAULT_ALLOWED_MODULES = ['wasi_snapshot_preview1', 'wasi_unstable', 'env'];

export class DirectWasmExecutor {
  private readonly compiledCache = new Map<string, WebAssembly.Module>();

  public static validateModuleImports(
    module: WebAssembly.Module,
    allowedModules: string[] = DEFAULT_ALLOWED_MODULES
  ): { valid: boolean; disallowedImports: Array<{ module: string; name: string; kind: string }> } {
    const allowed = new Set(allowedModules);
    const imports = WebAssembly.Module.imports(module);
    const disallowed = imports.filter((imp) => !allowed.has(imp.module));
    return {
      valid: disallowed.length === 0,
      disallowedImports: disallowed,
    };
  }

  public async compile(wasmBytes: Uint8Array, cacheKey?: string): Promise<{ module: WebAssembly.Module; compileMs: number; cacheHit: boolean }> {
    if (cacheKey && this.compiledCache.has(cacheKey)) {
      return { module: this.compiledCache.get(cacheKey)!, compileMs: 0, cacheHit: true };
    }
    const t0 = performance.now();
    const copy = new Uint8Array(wasmBytes.byteLength);
    copy.set(wasmBytes);
    const module = await WebAssembly.compile(copy);
    const compileMs = Number((performance.now() - t0).toFixed(3));
    if (cacheKey) {
      this.compiledCache.set(cacheKey, module);
    }
    return { module, compileMs, cacheHit: false };
  }

  public async execute(
    wasmBytes: Uint8Array,
    options: DirectWasmRunOptions = {},
    cacheKey?: string
  ): Promise<DirectWasmRunResult> {
    const { module, compileMs } = await this.compile(wasmBytes, cacheKey);
    const importCheck = DirectWasmExecutor.validateModuleImports(module, options.allowedImportModules);
    if (!importCheck.valid) {
      const bad = importCheck.disallowedImports.map((i) => `${i.module}.${i.name}`).join(', ');
      throw new Error(`DirectWasmExecutor rejected disallowed imports: ${bad}`);
    }

    const args = options.args ?? ['app.wasm'];
    const envEntries = Object.entries(options.env ?? {}).map(([k, v]) => `${k}=${v}`);
    const encoder = new TextEncoder();
    const decoder = new TextDecoder();

    const stdinBytes = typeof options.stdin === 'string' ? encoder.encode(options.stdin) : (options.stdin ?? new Uint8Array(0));
    let stdinOffset = 0;
    const stdoutChunks: Uint8Array[] = [];
    const stderrChunks: Uint8Array[] = [];

    const vfs = new Map<string, { data: Uint8Array; pos: number }>();
    if (options.files) {
      for (const [p, content] of Object.entries(options.files)) {
        const bytes = typeof content === 'string' ? encoder.encode(content) : new Uint8Array(content);
        vfs.set(p.replace(/^\/+/, ''), { data: bytes, pos: 0 });
      }
    }
    const openFds = new Map<number, { path: string; pos: number }>();
    let nextFd = 4; // 0=stdin, 1=stdout, 2=stderr, 3=preopen '/'

    let instanceMemory: WebAssembly.Memory | null = null;
    const getMem = (): WebAssembly.Memory => {
      if (!instanceMemory) throw new Error('Wasm module does not export memory');
      return instanceMemory;
    };

    const wasi = {
      args_sizes_get: (argcPtr: number, argvBufSizePtr: number): number => {
        const view = new DataView(getMem().buffer);
        const totalBytes = args.reduce((acc, a) => acc + encoder.encode(a).length + 1, 0);
        view.setUint32(argcPtr, args.length, true);
        view.setUint32(argvBufSizePtr, totalBytes, true);
        return 0;
      },
      args_get: (argvPtr: number, argvBufPtr: number): number => {
        const mem = new Uint8Array(getMem().buffer);
        const view = new DataView(getMem().buffer);
        let offset = argvBufPtr;
        for (let i = 0; i < args.length; i++) {
          view.setUint32(argvPtr + i * 4, offset, true);
          const encoded = encoder.encode(args[i]);
          mem.set(encoded, offset);
          mem[offset + encoded.length] = 0;
          offset += encoded.length + 1;
        }
        return 0;
      },
      environ_sizes_get: (countPtr: number, bufSizePtr: number): number => {
        const view = new DataView(getMem().buffer);
        const totalBytes = envEntries.reduce((acc, e) => acc + encoder.encode(e).length + 1, 0);
        view.setUint32(countPtr, envEntries.length, true);
        view.setUint32(bufSizePtr, totalBytes, true);
        return 0;
      },
      environ_get: (envPtr: number, envBufPtr: number): number => {
        const mem = new Uint8Array(getMem().buffer);
        const view = new DataView(getMem().buffer);
        let offset = envBufPtr;
        for (let i = 0; i < envEntries.length; i++) {
          view.setUint32(envPtr + i * 4, offset, true);
          const encoded = encoder.encode(envEntries[i]);
          mem.set(encoded, offset);
          mem[offset + encoded.length] = 0;
          offset += encoded.length + 1;
        }
        return 0;
      },
      clock_time_get: (_id: number, _precision: bigint, timePtr: number): number => {
        const view = new DataView(getMem().buffer);
        const ns = BigInt(Math.round(performance.now() * 1_000_000));
        view.setBigUint64(timePtr, ns, true);
        return 0;
      },
      fd_prestat_get: (fd: number, bufPtr: number): number => {
        if (fd !== 3) return 8; // EBADF
        const view = new DataView(getMem().buffer);
        view.setUint8(bufPtr, 0); // __WASI_PREOPENTYPE_DIR
        view.setUint32(bufPtr + 4, 1, true); // name_len = 1 ('/')
        return 0;
      },
      fd_prestat_dir_name: (fd: number, pathPtr: number, pathLen: number): number => {
        if (fd !== 3 || pathLen < 1) return 8;
        new Uint8Array(getMem().buffer)[pathPtr] = 47; // '/'
        return 0;
      },
      fd_fdstat_get: (fd: number, bufPtr: number): number => {
        if (fd > 3 && !openFds.has(fd)) return 8;
        const view = new DataView(getMem().buffer);
        view.setUint8(bufPtr, fd <= 2 ? 2 : fd === 3 ? 3 : 4);
        view.setUint16(bufPtr + 2, 0, true);
        view.setBigUint64(bufPtr + 8, 0xffffffffffffffffn, true);
        view.setBigUint64(bufPtr + 16, 0xffffffffffffffffn, true);
        return 0;
      },
      path_open: (
        dirFd: number,
        _dirflags: number,
        pathPtr: number,
        pathLen: number,
        oflags: number,
        _fsRightsBase: bigint,
        _fsRightsInheriting: bigint,
        _fdflags: number,
        fdOutPtr: number
      ): number => {
        if (dirFd !== 3) return 8;
        const rawPath = decoder.decode(new Uint8Array(getMem().buffer, pathPtr, pathLen)).replace(/^\/+/, '');
        const create = (oflags & 1) !== 0;
        const trunc = (oflags & 8) !== 0;
        if (!vfs.has(rawPath)) {
          if (!create) return 44; // ENOENT
          vfs.set(rawPath, { data: new Uint8Array(0), pos: 0 });
        } else if (trunc) {
          vfs.set(rawPath, { data: new Uint8Array(0), pos: 0 });
        }
        const fd = nextFd++;
        openFds.set(fd, { path: rawPath, pos: 0 });
        new DataView(getMem().buffer).setUint32(fdOutPtr, fd, true);
        return 0;
      },
      fd_write: (fd: number, iovsPtr: number, iovsLen: number, nwrittenPtr: number): number => {
        const mem = new Uint8Array(getMem().buffer);
        const view = new DataView(getMem().buffer);
        let written = 0;
        for (let i = 0; i < iovsLen; i++) {
          const ptr = view.getUint32(iovsPtr + i * 8, true);
          const len = view.getUint32(iovsPtr + i * 8 + 4, true);
          const slice = mem.slice(ptr, ptr + len);
          written += len;
          if (fd === 1) stdoutChunks.push(slice);
          else if (fd === 2) stderrChunks.push(slice);
          else if (openFds.has(fd)) {
            const handle = openFds.get(fd)!;
            const entry = vfs.get(handle.path)!;
            const needed = handle.pos + len;
            if (needed > entry.data.length) {
              const grown = new Uint8Array(needed);
              grown.set(entry.data);
              entry.data = grown;
            }
            entry.data.set(slice, handle.pos);
            handle.pos += len;
          } else {
            return 8;
          }
        }
        view.setUint32(nwrittenPtr, written, true);
        return 0;
      },
      fd_read: (fd: number, iovsPtr: number, iovsLen: number, nreadPtr: number): number => {
        const mem = new Uint8Array(getMem().buffer);
        const view = new DataView(getMem().buffer);
        let totalRead = 0;
        if (fd === 0) {
          for (let i = 0; i < iovsLen; i++) {
            const ptr = view.getUint32(iovsPtr + i * 8, true);
            const len = view.getUint32(iovsPtr + i * 8 + 4, true);
            const avail = Math.min(len, stdinBytes.length - stdinOffset);
            if (avail > 0) {
              mem.set(stdinBytes.subarray(stdinOffset, stdinOffset + avail), ptr);
              stdinOffset += avail;
              totalRead += avail;
            }
          }
        } else if (openFds.has(fd)) {
          const handle = openFds.get(fd)!;
          const entry = vfs.get(handle.path)!;
          for (let i = 0; i < iovsLen; i++) {
            const ptr = view.getUint32(iovsPtr + i * 8, true);
            const len = view.getUint32(iovsPtr + i * 8 + 4, true);
            const avail = Math.min(len, entry.data.length - handle.pos);
            if (avail > 0) {
              mem.set(entry.data.subarray(handle.pos, handle.pos + avail), ptr);
              handle.pos += avail;
              totalRead += avail;
            }
          }
        } else {
          return 8;
        }
        view.setUint32(nreadPtr, totalRead, true);
        return 0;
      },
      fd_seek: (fd: number, offset: bigint, whence: number, newOffsetPtr: number): number => {
        const handle = openFds.get(fd);
        if (!handle) return 8;
        const entry = vfs.get(handle.path)!;
        const off = Number(offset);
        let next = handle.pos;
        if (whence === 0) next = off;
        else if (whence === 1) next = handle.pos + off;
        else if (whence === 2) next = entry.data.length + off;
        if (next < 0) return 28; // EINVAL
        handle.pos = next;
        new DataView(getMem().buffer).setBigUint64(newOffsetPtr, BigInt(next), true);
        return 0;
      },
      fd_close: (fd: number): number => {
        if (fd <= 3) return 0;
        return openFds.delete(fd) ? 0 : 8;
      },
      random_get: (bufPtr: number, bufLen: number): number => {
        const view = new Uint8Array(getMem().buffer, bufPtr, bufLen);
        if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
          crypto.getRandomValues(view);
        }
        return 0;
      },
      proc_exit: (code: number): never => {
        throw new WasiExitError(code);
      },
    };

    const tInst = performance.now();
    const fallbackMemory = new WebAssembly.Memory({ initial: 1, maximum: options.memoryMaxPages ?? 256 });
    const instance = await WebAssembly.instantiate(module, {
      wasi_snapshot_preview1: wasi,
      wasi_unstable: wasi,
      env: { memory: fallbackMemory },
    });
    const instantiateMs = Number((performance.now() - tInst).toFixed(3));
    instanceMemory = (instance.exports.memory as WebAssembly.Memory) || fallbackMemory;

    let exitCode = 0;
    const tExec = performance.now();
    try {
      const entry = (instance.exports._start || instance.exports.main) as (() => number | void) | undefined;
      if (typeof entry !== 'function') {
        throw new Error('DirectWasmExecutor: module exports neither _start nor main');
      }
      const ret = entry();
      if (typeof ret === 'number') exitCode = ret;
    } catch (err) {
      if (err instanceof WasiExitError) {
        exitCode = err.exitCode;
      } else {
        throw err;
      }
    }
    const execMs = Number((performance.now() - tExec).toFixed(3));

    const concat = (chunks: Uint8Array[]): string => {
      const total = chunks.reduce((acc, c) => acc + c.length, 0);
      const out = new Uint8Array(total);
      let pos = 0;
      for (const c of chunks) {
        out.set(c, pos);
        pos += c.length;
      }
      return decoder.decode(out);
    };

    const outFiles: Record<string, Uint8Array> = {};
    for (const [k, v] of vfs.entries()) {
      outFiles[k] = new Uint8Array(v.data);
    }

    return {
      exitCode,
      stdout: concat(stdoutChunks),
      stderr: concat(stderrChunks),
      files: outFiles,
      compileMs,
      instantiateMs,
      execMs,
      processModel: 'browser-native-workspace',
    };
  }
}
