/**
 * Phase 34 — WebAssembly Linux Syscall Bridge
 * Routes kernel/user syscalls (`getpid`, `brk`, `mmap`, `munmap`, `mprotect`, `fork`, `wait4`, `exit`, `write`)
 * to WasmMemoryManager, WasmProcessRuntime, and WasmDevices.
 */

import { WasmProcessRuntime } from './WasmProcessRuntime.ts';
import { WasmConsoleDevice } from './WasmDevices.ts';

export class WasmSyscallBridge {
  private syscallCount = 0;
  private readonly procs: WasmProcessRuntime;
  private readonly consoleDev: WasmConsoleDevice;

  constructor(procs: WasmProcessRuntime, consoleDev: WasmConsoleDevice) {
    this.procs = procs;
    this.consoleDev = consoleDev;
  }

  public getSyscallCount(): number {
    return this.syscallCount;
  }

  public dispatch(pid: number, nr: number, a0 = 0, a1 = 0, a2 = 0): number {
    this.syscallCount++;
    const space = this.procs.memoryManager.getAddressSpace(pid);
    switch (nr) {
      case 172: // getpid
        return pid;
      case 214: // brk
        return space ? space.brk(a0) : -12;
      case 222: // mmap(hint, len, prot)
        return space ? space.mmap(a0, a1, a2) : -12;
      case 215: // munmap(addr, len)
        return space ? space.munmap(a0, a1) : -22;
      case 226: // mprotect(addr, len, prot)
        return space ? space.mprotect(a0, a1, a2) : -22;
      case 220: // clone/fork
        return this.procs.fork(pid).childPid;
      case 93: // exit
        this.procs.exit(pid, a0);
        return 0;
      case 64: { // write(fd, addr, len)
        if (!space) return -9;
        if (a0 === 1 || a0 === 2) {
          const bytes = space.readBytes(a1, a2);
          this.consoleDev.writeOutput(new TextDecoder().decode(bytes));
          return bytes.length;
        }
        return -9;
      }
      default:
        return -38; // ENOSYS
    }
  }
}
