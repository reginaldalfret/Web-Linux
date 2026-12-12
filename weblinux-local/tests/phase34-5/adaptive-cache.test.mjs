import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AdaptiveCacheManager,
  sha256Hex,
  selectAdaptiveBudgetMB,
} from '../../runtime/cache/AdaptiveCacheManager.ts';
import { SharedArtifactCache } from '../../runtime/cache/SharedArtifactCache.ts';
import { AdaptivePrefetchEngine } from '../../runtime/cache/AdaptivePrefetchEngine.ts';
import { WasmKernelLoader } from '../../runtime/wasmLinux/WasmKernelLoader.ts';

function makeFakeOpfsBackend() {
  const store = new Map();
  return {
    isSupported: () => true,
    async getBytes(ck, expectedSha) {
      const rec = store.get(ck);
      if (!rec) return null;
      const actual = await sha256Hex(rec.bytes);
      if (expectedSha && actual !== expectedSha.toLowerCase()) {
        store.delete(ck);
        return null;
      }
      return rec.bytes;
    },
    async putBytes(ck, sha256, bytes) {
      store.set(ck, { sha256, bytes: new Uint8Array(bytes) });
      return true;
    },
    async deleteEntry(ck) {
      store.delete(ck);
    },
    async clearDisposableCache() {
      const n = store.size;
      store.clear();
      return n;
    },
    async getUsageBytes() {
      let total = 0;
      for (const v of store.values()) total += v.bytes.byteLength;
      return total;
    },
    corruptRaw(ck) {
      const rec = store.get(ck);
      if (rec) rec.bytes[0] ^= 0xff;
    },
  };
}

test('Phase 34.5.1: AdaptiveCacheManager enforces RAM budget, weighted LRU eviction, and active reference protection', async () => {
  const cache = new AdaptiveCacheManager(1); // 1 MB budget
  const a = new Uint8Array(400 * 1024).fill(1);
  const b = new Uint8Array(400 * 1024).fill(2);
  const c = new Uint8Array(400 * 1024).fill(3);

  const ka = { namespace: 't', artifactHash: await sha256Hex(a), architecture: 'wasm32', abiVersion: '6.12' };
  const kb = { namespace: 't', artifactHash: await sha256Hex(b), architecture: 'wasm32', abiVersion: '6.12' };
  const kc = { namespace: 't', artifactHash: await sha256Hex(c), architecture: 'wasm32', abiVersion: '6.12' };

  await cache.put(ka, a, { verified: true });
  cache.retain(ka); // protect 'a' as active
  await cache.put(kb, b, { verified: true });
  await cache.put(kc, c, { verified: true }); // triggers eviction of 'b', never 'a'

  assert.equal(cache.has(ka), true, 'Active referenced entry must not be evicted');
  assert.equal(cache.has(kb), false, 'Unreferenced LRU entry should be evicted');
  assert.equal(cache.has(kc), true, 'New entry should be admitted');
  assert.ok(cache.getStats().ramUsedBytes <= 1024 * 1024);

  cache.release(ka);
});

test('Phase 34.5.2: OPFS backend SHA-256 corruption detection, recovery, and request coalescing', async () => {
  const cache = new AdaptiveCacheManager(4);
  const opfs = makeFakeOpfsBackend();
  let corruptions = 0;
  cache.attachOpfsBackend({
    ...opfs,
    async getBytes(ck, expectedSha) {
      const res = await opfs.getBytes(ck, expectedSha);
      if (!res) corruptions += 1;
      return res;
    },
  });

  const payload = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const hash = await sha256Hex(payload);
  const key = { namespace: 'bin', artifactHash: hash, architecture: 'wasm32', abiVersion: '6.12' };
  await cache.put(key, payload, { verified: true });

  // Evict from RAM so next get() hits OPFS, then corrupt OPFS object
  cache.evict(payload.byteLength);
  opfs.corruptRaw(`bin:wasm32:6.12:${hash}`);

  const corruptedGet = await cache.get(key);
  assert.equal(corruptedGet, null, 'Corrupted OPFS entry must be rejected and evicted');
  assert.ok(corruptions >= 1);

  let runs = 0;
  const [r1, r2] = await Promise.all([
    cache.coalesce('same-url', async () => {
      runs += 1;
      await new Promise((r) => setTimeout(r, 15));
      return 42;
    }),
    cache.coalesce('same-url', async () => {
      runs += 1;
      return 99;
    }),
  ]);
  assert.equal(runs, 1);
  assert.equal(r1, 42);
  assert.equal(r2, 42);
});

test('Phase 34.5.3: SharedArtifactCache enforces strict libc/ABI isolation and verified package caching', async () => {
  const cache = new AdaptiveCacheManager(8);
  const shared = new SharedArtifactCache(cache);
  const bytes = new Uint8Array([10, 20, 30, 40]);
  const hash = await sha256Hex(bytes);

  const glibcKey = shared.makeLibcBinaryKey('bash', hash, 'glibc');
  const muslKey = shared.makeLibcBinaryKey('bash', hash, 'musl');

  assert.equal(await shared.putSharedArtifact(glibcKey, bytes), true);
  assert.ok(await shared.getSharedArtifact(glibcKey));
  assert.equal(await shared.getSharedArtifact(muslKey), null, 'glibc artifact must never satisfy musl lookup');

  const pkgKey = {
    distroId: 'debian',
    packageName: 'grep',
    version: '3.11',
    architecture: 'wasm32',
    libc: 'glibc',
    abiVersion: 'wasm32-hwjs-linux-6.12',
    sha256: hash,
  };
  assert.equal(await shared.putVerifiedPackageArchive(pkgKey, bytes), true);
  assert.ok(await shared.getVerifiedPackageArchive(pkgKey));
});

test('Phase 34.5.4: WasmKernelLoader reuses compiled WebAssembly.Module on repeat load', async () => {
  const cache = AdaptiveCacheManager.getInstance();
  await cache.clearCache({ includeOpfs: false, forcePinned: true });
  cache.setBudgetMB(64);

  // Minimal valid Wasm module exporting `hwjs_done`, `wasm_start_kernel`, `wasm_syscall`, `__wasm_call_ctors`
  const minimalWasm = new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    0x01, 0x04, 0x01, 0x60, 0x00, 0x00,
    0x03, 0x02, 0x01, 0x00,
    0x07, 0x0d, 0x01, 0x09, 0x68, 0x77, 0x6a, 0x73, 0x5f, 0x64, 0x6f, 0x6e, 0x65, 0x00, 0x00,
    0x0a, 0x04, 0x01, 0x02, 0x00, 0x0b,
  ]);
  const sha = await sha256Hex(minimalWasm);
  const loader = new WasmKernelLoader();

  const first = await loader.loadAndVerify(minimalWasm, {
    abiVersion: 'test-abi',
    expectedSha256: sha,
    requiredExports: ['hwjs_done'],
  });
  const second = await loader.loadAndVerify(minimalWasm, {
    abiVersion: 'test-abi',
    expectedSha256: sha,
    requiredExports: ['hwjs_done'],
  });
  assert.equal(first.module === second.module, true, 'Compiled WebAssembly.Module should be reused');
  assert.equal(second.compileMs, 0);
});

test('Phase 34.5.5: Memory pressure & prefetch cancellation work cleanly', async () => {
  const cache = new AdaptiveCacheManager(16);
  const prefetch = new AdaptivePrefetchEngine(cache);
  cache.handleMemoryPressure(true);
  const res = await prefetch.prefetchUrls(['http://127.0.0.1:1/never-fetched']);
  assert.ok(res.skippedDueToPressure >= 1);
  cache.recoverFromMemoryPressure();
  const budget = selectAdaptiveBudgetMB();
  assert.ok(budget.budgetMB >= 64);
});
