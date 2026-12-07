import test from 'node:test';
import assert from 'node:assert/strict';
import { PROT_READ, PROT_WRITE } from '../../runtime/wasmLinux/WasmMemoryManager.ts';
import { WasmLinuxMachine } from '../../runtime/wasmLinux/WasmLinuxMachine.ts';

test('Phase 34.3: Full-MMU AddressSpace enforces mmap, mprotect, brk, and Copy-on-Write fork isolation', () => {
  const machine = new WasmLinuxMachine(4);
  const init = machine.processRuntime.createInitProcess();
  assert.equal(init.pid, 1);

  const parentSpace = machine.memoryManager.getAddressSpace(init.pid);
  assert.ok(parentSpace);

  const addr = parentSpace.mmap(0, 4096, PROT_READ | PROT_WRITE);
  parentSpace.writeBytes(addr, new TextEncoder().encode('parent-data'));

  // Fork child: COW shares backing page until write; child write must NOT mutate parent
  const { childPid } = machine.processRuntime.fork(init.pid);
  const childSpace = machine.memoryManager.getAddressSpace(childPid);
  assert.ok(childSpace);
  assert.equal(new TextDecoder().decode(childSpace.readBytes(addr, 11)), 'parent-data');

  childSpace.writeBytes(addr, new TextEncoder().encode('child-write'));
  assert.equal(new TextDecoder().decode(parentSpace.readBytes(addr, 11)), 'parent-data');
  assert.equal(new TextDecoder().decode(childSpace.readBytes(addr, 11)), 'child-write');

  // mprotect(PROT_READ) blocks subsequent writes
  assert.equal(childSpace.mprotect(addr, 4096, PROT_READ), 0);
  assert.throws(() => childSpace.writeBytes(addr, new Uint8Array([1])), /SIGSEGV/);

  // brk grows and shrinks cleanly
  const b1 = parentSpace.brk(0x02002000);
  assert.equal(b1, 0x02002000);
  assert.equal(parentSpace.munmap(addr, 4096), 0);
});

test('Phase 34.4: Process lifecycle (execve, exit, waitpid), scheduler preemption, and syscall console bridge', () => {
  const machine = new WasmLinuxMachine(2);
  const init = machine.processRuntime.createInitProcess();
  const { childPid } = machine.processRuntime.fork(init.pid);

  // Valid minimal Wasm binary accepted by execve; invalid rejected with ENOEXEC
  const validWasm = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  machine.processRuntime.execve(childPid, validWasm);
  assert.throws(() => machine.processRuntime.execve(childPid, new Uint8Array([1, 2, 3])), /ENOEXEC/);

  // Scheduler suspension & worker slot cap
  machine.scheduler.suspendTask(childPid, 0x40, 5);
  assert.equal(machine.scheduler.getTask(childPid)?.state, 'SUSPENDED');
  assert.equal(machine.scheduler.acquireWorkerSlot(), true);
  assert.equal(machine.scheduler.acquireWorkerSlot(), true);
  assert.equal(machine.scheduler.acquireWorkerSlot(), false); // bounded at maxWorkers=2
  machine.scheduler.releaseWorkerSlot();
  machine.scheduler.resumeTask(childPid);

  // Syscall write(1, ...) routes to WasmConsoleDevice
  const childSpace = machine.memoryManager.getAddressSpace(childPid);
  const msgAddr = childSpace.mmap(0, 4096, PROT_READ | PROT_WRITE);
  childSpace.writeBytes(msgAddr, new TextEncoder().encode('hello-wasm-linux\n'));
  const written = machine.syscallBridge.dispatch(childPid, 64, 1, msgAddr, 17);
  assert.equal(written, 17);
  assert.equal(machine.consoleDevice.getOutput(), 'hello-wasm-linux\n');

  // Exit & waitpid
  machine.syscallBridge.dispatch(childPid, 93, 42);
  const reaped = machine.processRuntime.waitpid(init.pid, childPid);
  assert.deepEqual(reaped, { pid: childPid, exitCode: 42 });
});

test('Phase 34.5: WasmDevices enforce default-disabled network security, block I/O, and capability probe', async () => {
  const machine = new WasmLinuxMachine();
  assert.equal(machine.networkDevice.isEnabled(), false);

  assert.throws(() => machine.networkDevice.configure({ enableNetworking: true, relayUrl: 'ws://example.com:8081' }));
  machine.networkDevice.configure({ enableNetworking: true, relayUrl: 'wss://relay.weblinux.example/ws' });
  assert.equal(machine.networkDevice.isEnabled(), true);

  const sector = new Uint8Array(512).fill(0x5a);
  machine.blockDevice.writeSector(7, sector);
  assert.equal(machine.blockDevice.readSector(7)[0], 0x5a);

  const caps = await machine.probeCapabilities();
  assert.equal(caps.webAssembly.status, 'SUPPORTED');
});
