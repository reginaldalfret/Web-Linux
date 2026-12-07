/**
 * Phase 34 — Bounded WebAssembly CPU Scheduler
 * Models task states (`RUNNABLE`, `BLOCKED`, `SUSPENDED`, `ZOMBIE`), bounded worker slots,
 * time-slice budgeting, and cooperative/preemptive yield checkpoints so the host UI stays responsive.
 */

export type TaskState = 'RUNNABLE' | 'BLOCKED' | 'SUSPENDED' | 'ZOMBIE';

export interface ScheduledTask {
  pid: number;
  state: TaskState;
  timeSliceMs: number;
  cpuUsedMs: number;
  yieldCount: number;
  continuationPc: number;
}

export class WasmCpuScheduler {
  private readonly tasks = new Map<number, ScheduledTask>();
  private readonly maxWorkers: number;
  private activeWorkers = 0;

  constructor(maxWorkers = 4) {
    this.maxWorkers = Math.max(1, Math.min(8, maxWorkers));
  }

  public getMaxWorkers(): number {
    return this.maxWorkers;
  }

  public registerTask(pid: number, timeSliceMs = 10): ScheduledTask {
    const task: ScheduledTask = {
      pid,
      state: 'RUNNABLE',
      timeSliceMs,
      cpuUsedMs: 0,
      yieldCount: 0,
      continuationPc: 0,
    };
    this.tasks.set(pid, task);
    return task;
  }

  public suspendTask(pid: number, pc: number, cpuDeltaMs: number): void {
    const t = this.tasks.get(pid);
    if (!t) return;
    t.state = 'SUSPENDED';
    t.continuationPc = pc;
    t.cpuUsedMs += cpuDeltaMs;
    t.yieldCount++;
  }

  public resumeTask(pid: number): ScheduledTask | null {
    const t = this.tasks.get(pid);
    if (!t || t.state === 'ZOMBIE') return null;
    t.state = 'RUNNABLE';
    return t;
  }

  public blockTask(pid: number): void {
    const t = this.tasks.get(pid);
    if (t && t.state !== 'ZOMBIE') t.state = 'BLOCKED';
  }

  public markZombie(pid: number): void {
    const t = this.tasks.get(pid);
    if (t) t.state = 'ZOMBIE';
  }

  public acquireWorkerSlot(): boolean {
    if (this.activeWorkers >= this.maxWorkers) return false;
    this.activeWorkers++;
    return true;
  }

  public releaseWorkerSlot(): void {
    if (this.activeWorkers > 0) this.activeWorkers--;
  }

  public getTask(pid: number): ScheduledTask | null {
    return this.tasks.get(pid) || null;
  }
}
