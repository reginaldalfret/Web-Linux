/**
 * Phase 34 — Full-MMU Virtual Address Space & Page Table Abstraction
 * Implements 4 KiB virtual pages with mmap, munmap, mprotect, brk, demand-zero allocation,
 * permission enforcement (PROT_READ|WRITE|EXEC), and Copy-on-Write (COW) fork cloning.
 */

export const PAGE_SIZE = 4096;
export const PROT_NONE = 0;
export const PROT_READ = 1;
export const PROT_WRITE = 2;
export const PROT_EXEC = 4;

interface PageEntry {
  prot: number;
  cow: boolean;
  data: Uint8Array;
}

export class AddressSpace {
  private readonly pages = new Map<number, PageEntry>();
  private nextMmapAddr = 0x10000000;
  private heapStart = 0x02000000;
  private heapBreak = 0x02000000;

  private alignDown(addr: number): number {
    return (addr >>> 0) & ~(PAGE_SIZE - 1);
  }

  private alignUp(size: number): number {
    return (size + PAGE_SIZE - 1) & ~(PAGE_SIZE - 1);
  }

  public getBrk(): number {
    return this.heapBreak;
  }

  public brk(newBrk: number): number {
    if (newBrk === 0 || newBrk < this.heapStart) return this.heapBreak;
    const oldTop = this.alignUp(this.heapBreak);
    const newTop = this.alignUp(newBrk);
    if (newTop > oldTop) {
      for (let addr = oldTop; addr < newTop; addr += PAGE_SIZE) {
        if (!this.pages.has(addr)) {
          this.pages.set(addr, { prot: PROT_READ | PROT_WRITE, cow: false, data: new Uint8Array(PAGE_SIZE) });
        }
      }
    } else if (newTop < oldTop) {
      for (let addr = newTop; addr < oldTop; addr += PAGE_SIZE) {
        this.pages.delete(addr);
      }
    }
    this.heapBreak = newBrk;
    return this.heapBreak;
  }

  public mmap(hintAddr: number, length: number, prot: number): number {
    if (length <= 0) throw new Error('EINVAL: mmap length must be > 0');
    const alignedLen = this.alignUp(length);
    let base = hintAddr > 0 ? this.alignDown(hintAddr) : this.nextMmapAddr;
    if (hintAddr === 0) {
      this.nextMmapAddr += alignedLen;
    }
    for (let off = 0; off < alignedLen; off += PAGE_SIZE) {
      this.pages.set(base + off, {
        prot,
        cow: false,
        data: new Uint8Array(PAGE_SIZE),
      });
    }
    return base;
  }

  public munmap(addr: number, length: number): number {
    if ((addr & (PAGE_SIZE - 1)) !== 0 || length <= 0) return -22; // EINVAL
    const alignedLen = this.alignUp(length);
    for (let off = 0; off < alignedLen; off += PAGE_SIZE) {
      this.pages.delete(addr + off);
    }
    return 0;
  }

  public mprotect(addr: number, length: number, prot: number): number {
    if ((addr & (PAGE_SIZE - 1)) !== 0 || length <= 0) return -22;
    const alignedLen = this.alignUp(length);
    for (let off = 0; off < alignedLen; off += PAGE_SIZE) {
      const entry = this.pages.get(addr + off);
      if (!entry) return -12; // ENOMEM
      entry.prot = prot;
    }
    return 0;
  }

  public writeBytes(addr: number, src: Uint8Array): void {
    for (let i = 0; i < src.length; i++) {
      const vaddr = addr + i;
      const pageBase = this.alignDown(vaddr);
      const entry = this.pages.get(pageBase);
      if (!entry) throw new Error(`SIGSEGV: unmapped write at 0x${vaddr.toString(16)}`);
      if ((entry.prot & PROT_WRITE) === 0) throw new Error(`SIGSEGV: write to read-only page at 0x${vaddr.toString(16)}`);
      if (entry.cow) {
        entry.data = new Uint8Array(entry.data);
        entry.cow = false;
      }
      entry.data[vaddr - pageBase] = src[i];
    }
  }

  public readBytes(addr: number, length: number): Uint8Array {
    const out = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      const vaddr = addr + i;
      const pageBase = this.alignDown(vaddr);
      const entry = this.pages.get(pageBase);
      if (!entry) throw new Error(`SIGSEGV: unmapped read at 0x${vaddr.toString(16)}`);
      if ((entry.prot & PROT_READ) === 0) throw new Error(`SIGSEGV: read from non-readable page at 0x${vaddr.toString(16)}`);
      out[i] = entry.data[vaddr - pageBase];
    }
    return out;
  }

  /**
   * Copy-on-Write clone for fork(): parent and child share backing buffers marked `cow: true`
   * until either process writes, preserving full address-space isolation.
   */
  public cloneCow(): AddressSpace {
    const child = new AddressSpace();
    child.nextMmapAddr = this.nextMmapAddr;
    child.heapStart = this.heapStart;
    child.heapBreak = this.heapBreak;
    for (const [pageBase, entry] of this.pages.entries()) {
      entry.cow = true;
      child.pages.set(pageBase, {
        prot: entry.prot,
        cow: true,
        data: entry.data,
      });
    }
    return child;
  }

  public getMappedPageCount(): number {
    return this.pages.size;
  }
}

export class WasmMemoryManager {
  private readonly spaces = new Map<number, AddressSpace>();

  public createAddressSpace(pid: number): AddressSpace {
    const space = new AddressSpace();
    this.spaces.set(pid, space);
    return space;
  }

  public cloneForFork(parentPid: number, childPid: number): AddressSpace {
    const parent = this.spaces.get(parentPid);
    if (!parent) throw new Error(`Missing parent address space for PID ${parentPid}`);
    const child = parent.cloneCow();
    this.spaces.set(childPid, child);
    return child;
  }

  public getAddressSpace(pid: number): AddressSpace | null {
    return this.spaces.get(pid) || null;
  }

  public destroyAddressSpace(pid: number): void {
    this.spaces.delete(pid);
  }
}
