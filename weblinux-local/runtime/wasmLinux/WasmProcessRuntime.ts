/**
 * Phase 34 — Wasm-Native Process Runtime
 * Tracks PIDs, PPIDs, file descriptors, env/cwd, COW fork(), waitpid(), and binfmt_wasm execve().
 */

import { WasmMemoryManager } from './WasmMemoryManager.ts';
import { WasmCpuScheduler } from './WasmCpuScheduler.ts';

export interface ProcessDescriptor {
  pid: number;
  ppid: number;
  cwd: string;
  env: Record<string, string>;
  fds: Map<number, { path: string; flags: number; offset: number }>;
  exitCode: number | null;
  executableFormat: 'wasm-linux' | 'init';
}

export class WasmProcessRuntime {
  private nextPid = 1;
  private readonly procs = new Map<number, ProcessDescriptor>();
  public readonly memoryManager: WasmMemoryManager;
  public readonly scheduler: WasmCpuScheduler;

  constructor(memoryManager: WasmMemoryManager, scheduler: WasmCpuScheduler) {
    this.memoryManager = memoryManager;
    this.scheduler = scheduler;
  }

  public createInitProcess(): ProcessDescriptor {
    const pid = this.nextPid++;
    const fds = new Map<number, { path: string; flags: number; offset: number }>([
      [0, { path: '/dev/console', flags: 0, offset: 0 }],
      [1, { path: '/dev/console', flags: 1, offset: 0 }],
      [2, { path: '/dev/console', flags: 1, offset: 0 }],
    ]);
    const proc: ProcessDescriptor = {
      pid,
      ppid: 0,
      cwd: '/',
      env: { PATH: '/bin:/usr/bin', HOME: '/root' },
      fds,
      exitCode: null,
      executableFormat: 'init',
    };
    this.procs.set(pid, proc);
    this.memoryManager.createAddressSpace(pid);
    this.scheduler.registerTask(pid);
    return proc;
  }

  public fork(parentPid: number): { parentPid: number; childPid: number } {
    const parent = this.procs.get(parentPid);
    if (!parent) throw new Error(`ESRCH: unknown parent PID ${parentPid}`);
    const childPid = this.nextPid++;
    const childFds = new Map<number, { path: string; flags: number; offset: number }>();
    for (const [fd, desc] of parent.fds.entries()) {
      childFds.set(fd, { ...desc });
    }
    const child: ProcessDescriptor = {
      pid: childPid,
      ppid: parentPid,
      cwd: parent.cwd,
      env: { ...parent.env },
      fds: childFds,
      exitCode: null,
      executableFormat: parent.executableFormat,
    };
    this.procs.set(childPid, child);
    this.memoryManager.cloneForFork(parentPid, childPid);
    this.scheduler.registerTask(childPid);
    return { parentPid, childPid };
  }

  public execve(pid: number, wasmBytes: Uint8Array): void {
    const proc = this.procs.get(pid);
    if (!proc) throw new Error(`ESRCH: unknown PID ${pid}`);
    if (!WebAssembly.validate(wasmBytes)) {
      throw new Error('ENOEXEC: invalid WebAssembly Linux binary');
    }
    proc.executableFormat = 'wasm-linux';
  }

  public exit(pid: number, code: number): void {
    const proc = this.procs.get(pid);
    if (!proc) return;
    proc.exitCode = code;
    this.scheduler.markZombie(pid);
    this.memoryManager.destroyAddressSpace(pid);
  }

  public waitpid(parentPid: number, childPid: number): { pid: number; exitCode: number } | null {
    const child = this.procs.get(childPid);
    if (!child || child.ppid !== parentPid || child.exitCode === null) return null;
    const code = child.exitCode;
    this.procs.delete(childPid);
    return { pid: childPid, exitCode: code };
  }

  public getProcess(pid: number): ProcessDescriptor | null {
    return this.procs.get(pid) || null;
  }
}
