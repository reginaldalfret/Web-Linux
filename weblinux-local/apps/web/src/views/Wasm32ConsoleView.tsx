import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Terminal,
  Play,
  Square,
  RotateCcw,
  Copy,
  Check,
  ShieldCheck,
  Cpu,
  HardDrive,
  ArrowLeft,
  AlertTriangle,
  Database,
  Trash2,
} from 'lucide-react';
import { DistributionManifest, Wasm32LifecycleState } from '../../../../runtime/types';
import { WasmLinuxMachine } from '../../../../runtime/wasmLinux/WasmLinuxMachine';
import { ExecutionRouter } from '../../../../runtime/execution/ExecutionRouter';
import {
  AdaptiveCacheManager,
  selectAdaptiveBudgetMB,
  sha256Hex,
} from '../../../../runtime/cache/AdaptiveCacheManager';
import type { CacheKey, CacheStats } from '../../../../runtime/cache/AdaptiveCacheManager';
import { OpfsArtifactCache } from '../../../../runtime/cache/OpfsArtifactCache';
import { SharedArtifactCache } from '../../../../runtime/cache/SharedArtifactCache';
import { AuroraBackdrop } from '../components/AuroraBackdrop';

interface Wasm32ConsoleViewProps {
  manifest: DistributionManifest;
  onExit: () => void;
}

const STATE_PROGRESS: Record<Wasm32LifecycleState, number> = {
  idle: 0,
  preflight: 12,
  'loading-artifacts': 30,
  'initializing-runtime': 48,
  'booting-kernel': 65,
  'kernel-running': 80,
  'initializing-userspace': 90,
  'shell-ready': 100,
  stopping: 50,
  stopped: 0,
  error: 0,
};

export const Wasm32ConsoleView: React.FC<Wasm32ConsoleViewProps> = ({ manifest, onExit }) => {
  const [lifecycleState, setLifecycleState] = useState<Wasm32LifecycleState>('idle');
  const [logs, setLogs] = useState<string[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [iframeKey, setIframeKey] = useState<number>(0);
  const [iframeActive, setIframeActive] = useState<boolean>(false);
  const [persistedFiles, setPersistedFiles] = useState<number>(0);
  const [opfsStatus, setOpfsStatus] = useState<string>('Checking OPFS...');
  const [cacheStats, setCacheStats] = useState<CacheStats>(() => AdaptiveCacheManager.getInstance().getStats());
  const [confirmClearCache, setConfirmClearCache] = useState<boolean>(false);
  const [bootMetrics, setBootMetrics] = useState<{
    artifactMs?: number;
    kernelRunningMs?: number;
    shellReadyMs?: number;
  }>({});

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const bootStartRef = useRef<number>(0);
  const activeRunIdRef = useRef<number>(0);
  const retainedKeysRef = useRef<CacheKey[]>([]);
  const logEndRef = useRef<HTMLDivElement | null>(null);
  const pendingBuffersRef = useRef<{
    distroId: string;
    vmlinuxBuffer: ArrayBuffer;
    rootfsManifest: any;
    rootfsBlobBuffer: ArrayBuffer;
    cmdline: string;
    runId: number;
  } | null>(null);

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => [...prev.slice(-299), line]);
  }, []);

  useEffect(() => {
    logEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' });
  }, [logs]);

  const releaseRetainedCacheEntries = useCallback(() => {
    const cache = AdaptiveCacheManager.getInstance();
    for (const k of retainedKeysRef.current) {
      cache.release(k);
    }
    retainedKeysRef.current = [];
    setCacheStats(cache.getStats());
  }, []);

  const stopGuest = useCallback(async () => {
    activeRunIdRef.current += 1;
    pendingBuffersRef.current = null;
    releaseRetainedCacheEntries();

    if (iframeActive && iframeRef.current?.contentWindow) {
      setLifecycleState('stopping');
      appendLog('[WebLinux] Flushing OPFS state and tearing down HardwareJS runtime...');
      await new Promise<void>((resolve) => {
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          window.removeEventListener('message', onMsg);
          resolve();
        };
        const onMsg = (ev: MessageEvent) => {
          if (ev.origin !== window.location.origin) return;
          if (ev.data?.source === 'weblinux-wasm32-host' && ev.data?.type === 'teardown-complete') {
            finish();
          }
        };
        window.addEventListener('message', onMsg);
        try {
          iframeRef.current?.contentWindow?.postMessage(
            { type: 'weblinux-wasm32-teardown' },
            window.location.origin
          );
        } catch {
          finish();
        }
        setTimeout(finish, 1200);
      });
    }

    setIframeActive(false);
    setLifecycleState('stopped');
    appendLog('[WebLinux] Runtime stopped and resources released.');
  }, [appendLog, iframeActive]);

  const startGuest = useCallback(async () => {
    const runId = activeRunIdRef.current + 1;
    activeRunIdRef.current = runId;
    bootStartRef.current = performance.now();
    setErrorMsg(null);
    setBootMetrics({});
    setLogs([]);

    const isCurrent = () => activeRunIdRef.current === runId;

    try {
      setLifecycleState('preflight');
      appendLog('[WebLinux] Checking browser capabilities (SharedArrayBuffer, COOP/COEP, Wasm SIMD/BulkMemory)...');

      const machine = new WasmLinuxMachine(2);
      const preflight = machine.preflight();
      if (!preflight.ok) {
        throw new Error(preflight.message);
      }
      const caps = await machine.probeCapabilities();
      if (caps.crossOriginIsolated.status !== 'SUPPORTED' || caps.sharedArrayBuffer.status !== 'SUPPORTED') {
        throw new Error('crossOriginIsolated + SharedArrayBuffer are required for Linux 6.12 wasm32.');
      }
      if (!isCurrent()) return;

      setLifecycleState('loading-artifacts');
      appendLog(`[WebLinux] Fetching and verifying vmlinux.wasm and ${manifest.id} rootfs (GNU Bash + Coreutils, BusyBox-free)...`);
      const tArt0 = performance.now();

      const cache = AdaptiveCacheManager.getInstance();
      const opfsBackend = new OpfsArtifactCache(() => cache.recordCorruption());
      cache.attachOpfsBackend(opfsBackend);
      void opfsBackend.recoverIncompleteWrites();

      const overrideCfg = (window as any).__WEBLINUX_CACHE_CONFIG__ as
        | { ramEnabled?: boolean; opfsEnabled?: boolean; ramBudgetMB?: number; fetchCache?: RequestCache }
        | undefined;
      if (overrideCfg) {
        cache.configure({
          ramEnabled: overrideCfg.ramEnabled,
          opfsEnabled: overrideCfg.opfsEnabled,
          ramBudgetMB: overrideCfg.ramBudgetMB,
        });
      } else if (cache.getStats().entryCount === 0 && cache.getStats().cacheHits === 0 && cache.getStats().cacheMisses === 0) {
        const adaptive = selectAdaptiveBudgetMB();
        cache.setBudgetMB(adaptive.budgetMB);
      }

      const fetchMode: RequestCache = overrideCfg?.fetchCache ?? 'force-cache';
      const sharedCache = new SharedArtifactCache(cache);
      const kernelSha = (manifest.integrity.kernelSha256 || '').toLowerCase();
      const kernelKey = sharedCache.makeKernelKey(kernelSha || 'vmlinux-wasm32');

      const baseUri = manifest.imageSource.baseUri.replace(/\/+$/, '');
      const [vmlinuxBytes, rfManifestRes] = await Promise.all([
        cache.coalesce(`fetch:kernel:${kernelSha}`, async () => {
          if (kernelSha) {
            const cachedKernel = await sharedCache.getSharedArtifact(kernelKey);
            if (cachedKernel) return cachedKernel;
          }
          const res = await fetch('/disk/wasm32-linux/vmlinux.wasm', { cache: fetchMode });
          if (!res.ok) throw new Error(`Failed to fetch vmlinux.wasm (${res.status})`);
          const bytes = new Uint8Array(await res.arrayBuffer());
          const actualSha = kernelSha || (await sha256Hex(bytes));
          await sharedCache.putSharedArtifact(sharedCache.makeKernelKey(actualSha), bytes, true);
          return bytes;
        }),
        fetch(`${baseUri}/rootfs.json`, { cache: 'no-store' }),
      ]);
      if (!rfManifestRes.ok) throw new Error(`Failed to fetch ${manifest.id} rootfs.json (${rfManifestRes.status})`);
      const rootfsManifest = await rfManifestRes.json();

      const rootfsKey: CacheKey = {
        namespace: `rootfs-blob-${manifest.id}`,
        artifactHash: `${manifest.id}-${rootfsManifest.blobBytes}-${rootfsManifest.entries?.length ?? 0}`,
        architecture: 'wasm32',
        abiVersion: 'wasm32-hwjs-linux-6.12',
        libc: manifest.id === 'alpine-wasm32' ? 'musl' : 'glibc',
      };

      const rootfsBytes = await cache.coalesce(`fetch:rootfs:${rootfsKey.artifactHash}`, async () => {
        const cachedRootfs = await cache.get<Uint8Array>(rootfsKey);
        if (cachedRootfs) return cachedRootfs.value;
        const rfBlobRes = await fetch(`${baseUri}/blob`, { cache: fetchMode });
        if (!rfBlobRes.ok) throw new Error(`Failed to fetch ${manifest.id} rootfs blob (${rfBlobRes.status})`);
        const bytes = new Uint8Array(await rfBlobRes.arrayBuffer());
        const hash = await sha256Hex(bytes);
        await cache.put({ ...rootfsKey, artifactHash: hash }, bytes, {
          sizeBytes: bytes.byteLength,
          verified: true,
          pinned: false,
          weight: 1.2,
          skipOpfsWrite: true,
        });
        // Also index under manifest signature key for fast warm RAM hit
        await cache.put(rootfsKey, bytes, {
          sizeBytes: bytes.byteLength,
          verified: true,
          pinned: false,
          weight: 1.2,
          skipOpfsWrite: true,
        });
        return bytes;
      });
      if (!isCurrent()) return;

      if (rootfsManifest.hasBusyBox === true) {
        throw new Error(`Security/Migration refusal: ${manifest.id} rootfs declares BusyBox.`);
      }

      if (cache.retain(kernelKey)) retainedKeysRef.current.push(kernelKey);
      if (cache.retain(rootfsKey)) retainedKeysRef.current.push(rootfsKey);

      const loadedKernel = await machine.verifyKernel(vmlinuxBytes, {
        abiVersion: 'wasm32-hwjs-linux-6.12',
        expectedSha256: manifest.integrity.kernelSha256,
        requiredExports: ['__wasm_call_ctors', 'wasm_start_kernel', 'wasm_syscall', 'hwjs_done'],
      });
      setCacheStats(cache.getStats());

      const vmlinuxBuffer = vmlinuxBytes.slice(0).buffer;
      const rootfsBlobBuffer = rootfsBytes.slice(0).buffer;

      const router = new ExecutionRouter();
      const routeDecision = await router.route({
        schemaVersion: 1,
        appId: manifest.id,
        binaryFormat: 'wasm32-hwjs-linux',
        isa: 'wasm32',
        abi: 'wasm32-hwjs-linux',
        sha256: manifest.integrity.kernelSha256 || '0'.repeat(64),
        preferredTarget: 'wasm32-hwjs',
        fallbackTarget: 'wasm32-hwjs',
      });
      if (routeDecision.selectedTarget !== 'wasm32-hwjs') {
        throw new Error(`Unexpected execution target: ${routeDecision.selectedTarget}`);
      }

      const artifactMs = Number((performance.now() - tArt0).toFixed(1));
      setBootMetrics((m) => ({ ...m, artifactMs }));
      appendLog(
        `[WebLinux] Verified vmlinux.wasm (${loadedKernel.sizeBytes} B) & ${manifest.id} rootfs (${rootfsBlobBuffer.byteLength} B, ${rootfsManifest.libc}) via ${routeDecision.selectedTarget} in ${artifactMs} ms.`
      );

      if (!isCurrent()) return;
      setLifecycleState('initializing-runtime');
      appendLog(`[WebLinux] Initializing HardwareJS runtime host & OPFS store (weblinux-wasm32-fs-${manifest.id})...`);
      pendingBuffersRef.current = {
        distroId: manifest.id,
        vmlinuxBuffer,
        rootfsManifest,
        rootfsBlobBuffer,
        cmdline: 'init=/bin/bash',
        runId,
      };
      setIframeKey((k) => k + 1);
      setIframeActive(true);
    } catch (err: any) {
      const msg = err?.message || String(err);
      setErrorMsg(msg);
      setLifecycleState('error');
      appendLog(`[Error] ${msg}`);
    }
  }, [appendLog, manifest]);

  useEffect(() => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.origin !== window.location.origin) return;
      const data = ev.data;
      if (!data || data.source !== 'weblinux-wasm32-host') return;

      if (data.type === 'host-loaded') {
        const pending = pendingBuffersRef.current;
        if (!pending || pending.runId !== activeRunIdRef.current) return;
        pendingBuffersRef.current = null;
        iframeRef.current?.contentWindow?.postMessage(
          {
            type: 'weblinux-wasm32-boot',
            distroId: pending.distroId,
            vmlinuxBuffer: pending.vmlinuxBuffer,
            rootfsManifest: pending.rootfsManifest,
            rootfsBlobBuffer: pending.rootfsBlobBuffer,
            cmdline: pending.cmdline,
            memoryMiB: manifest.runtimeRequirements.minMemoryMB || 512,
            vcpus: Math.min(manifest.runtimeRequirements.minCores || 2, navigator.hardwareConcurrency || 2),
          },
          window.location.origin
        );
      } else if (data.type === 'provider-ready') {
        const count = data.payload?.persistedCount ?? 0;
        setPersistedFiles(count);
        setOpfsStatus(count > 0 ? `OPFS restored (${count} entries)` : 'OPFS ready (clean)');
        setLifecycleState('booting-kernel');
        appendLog(`[WebLinux] Virtio-FS tunnel ready (OPFS hydrated ${count} entries). Booting Linux 6.12...`);
      } else if (data.type === 'hwjs-state') {
        const phase = data.payload?.phase;
        const running = Boolean(data.payload?.running);
        if (phase === 'kernel' && running) {
          const kernelRunningMs = Number((performance.now() - bootStartRef.current).toFixed(1));
          setBootMetrics((m) => ({ ...m, kernelRunningMs }));
          setLifecycleState((prev) => (prev === 'shell-ready' ? prev : 'kernel-running'));
          appendLog(`[Kernel] Linux 6.12 wasm32 running (${kernelRunningMs} ms). Starting ${manifest.id} GNU Bash init...`);
        } else if (phase === 'halted') {
          setLifecycleState('stopped');
          appendLog('[Kernel] Machine halted.');
        }
      } else if (data.type === 'shell-ready') {
        const shellReadyMs = Number((performance.now() - bootStartRef.current).toFixed(1));
        setBootMetrics((m) => ({ ...m, shellReadyMs }));
        setLifecycleState('shell-ready');
        appendLog(`[Userspace] ${manifest.id} GNU Bash 5.2 shell ready in ${shellReadyMs} ms.`);
      } else if (data.type === 'hwjs-fatal') {
        const line = data.payload?.line || 'Unknown HardwareJS fatal error';
        setErrorMsg(line);
        setLifecycleState('error');
        appendLog(`[Fatal] ${line}`);
      } else if (data.type === 'hwjs-notice') {
        if (data.payload?.line) appendLog(`[Notice] ${data.payload.line}`);
      } else if (data.type === 'opfs-persist') {
        if (data.payload?.ok) {
          setPersistedFiles(data.payload.count ?? 0);
          const slotTag =
            data.payload.activeSlot && data.payload.generation
              ? ` [slot-${data.payload.activeSlot} gen ${data.payload.generation}]`
              : '';
          setOpfsStatus(`OPFS synced (${data.payload.count ?? 0} entries)${slotTag}`);
        } else if (data.payload?.status === 'storage_full') {
          setOpfsStatus(`OPFS storage full: ${data.payload?.error || 'quota exceeded'}`);
        } else {
          setOpfsStatus(`OPFS error: ${data.payload?.error || 'unknown'}`);
        }
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [appendLog, manifest]);

  useEffect(() => {
    void startGuest();
    return () => {
      activeRunIdRef.current += 1;
    };
  }, []);

  const handleRestart = async () => {
    await stopGuest();
    await startGuest();
  };

  const handleCopyLog = async () => {
    try {
      await navigator.clipboard.writeText(logs.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable in headless context
    }
  };

  const progress = STATE_PROGRESS[lifecycleState] ?? 0;

  return (
    <div className="relative h-screen w-screen flex flex-col bg-[#050612] text-slate-100 overflow-hidden">
      <AuroraBackdrop />

      {/* Top Control Header */}
      <header className="relative z-10 px-4 py-2.5 border-b border-white/15 bg-[#0c0f24]/80 backdrop-blur-xl flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={async () => {
              await stopGuest();
              onExit();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/15 border border-white/15 text-slate-200 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-cyan-400" />
            <span className="font-semibold text-sm text-white">{manifest.name}</span>
            <span className="text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30">
              Experimental wasm32
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span
            data-testid="wasm32-lifecycle-state"
            className={`px-2.5 py-1 rounded-full font-mono border ${
              lifecycleState === 'shell-ready'
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : lifecycleState === 'error'
                ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
            }`}
          >
            {lifecycleState} ({progress}%)
          </span>

          <button
            type="button"
            onClick={() => void startGuest()}
            disabled={lifecycleState !== 'idle' && lifecycleState !== 'stopped' && lifecycleState !== 'error'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-emerald-600/80 hover:bg-emerald-500 disabled:opacity-40 text-white cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Start Linux</span>
          </button>

          <button
            type="button"
            onClick={() => void stopGuest()}
            disabled={lifecycleState === 'stopped' || lifecycleState === 'idle'}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-rose-600/80 hover:bg-rose-500 disabled:opacity-40 text-white cursor-pointer"
          >
            <Square className="w-3.5 h-3.5" />
            <span>Stop Linux</span>
          </button>

          <button
            type="button"
            onClick={() => void handleRestart()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-medium bg-indigo-600/80 hover:bg-indigo-500 text-white cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart Linux</span>
          </button>
        </div>
      </header>

      {/* Main Split Body */}
      <div className="relative z-10 flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-4 gap-3 p-3">
        {/* Left Diagnostics Sidebar */}
        <aside className="lg:col-span-1 rounded-2xl border border-white/15 bg-[#0c0f24]/75 backdrop-blur-xl p-3 flex flex-col gap-3 min-h-0 overflow-hidden">
          <div className="space-y-1.5 text-xs border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <Cpu className="w-3.5 h-3.5 text-cyan-400" />
              <span>Kernel & Userspace</span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 break-all">
              <div>Kernel: {manifest.kernelCompatibility}</div>
              <div>Userspace: GNU Bash 5.2 + Coreutils 9.5</div>
              <div>Package Mgr: {manifest.packageManager}</div>
              <div>SHA: {manifest.integrity.kernelSha256?.slice(0, 16)}...</div>
            </div>
          </div>

          <div className="space-y-1 text-xs border-b border-white/10 pb-2.5">
            <div className="flex items-center gap-1.5 text-slate-300 font-semibold">
              <HardDrive className="w-3.5 h-3.5 text-purple-400" />
              <span>OPFS Persistence</span>
            </div>
            <div data-testid="wasm32-opfs-status" className="text-[11px] font-mono text-slate-400">
              {opfsStatus} ({persistedFiles} files/dirs)
            </div>
            <div className="text-[11px] font-mono text-slate-500">
              {bootMetrics.artifactMs ? `Fetch+Verify: ${bootMetrics.artifactMs} ms` : ''}
              {bootMetrics.kernelRunningMs ? ` | Kernel: ${bootMetrics.kernelRunningMs} ms` : ''}
              {bootMetrics.shellReadyMs ? ` | Shell: ${bootMetrics.shellReadyMs} ms` : ''}
            </div>
          </div>

          <div data-testid="wasm32-cache-panel" className="space-y-1.5 text-xs border-b border-white/10 pb-2.5">
            <div className="flex items-center justify-between text-slate-300 font-semibold">
              <span className="flex items-center gap-1.5">
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                <span>Adaptive Cache</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-300">
                {cacheStats.hitRate}% hit ({cacheStats.cacheHits}/{cacheStats.cacheHits + cacheStats.cacheMisses})
              </span>
            </div>
            <div className="text-[11px] font-mono text-slate-400 space-y-0.5">
              <div>
                RAM: {(cacheStats.ramUsedBytes / (1024 * 1024)).toFixed(1)} /{' '}
                {(cacheStats.ramBudgetBytes / (1024 * 1024)).toFixed(0)} MB | Wasm: {cacheStats.wasmModuleCount}
              </div>
              <div>
                OPFS: {(cacheStats.opfsUsedBytes / (1024 * 1024)).toFixed(1)} MB | Evict: {cacheStats.evictions} | Corrupt:{' '}
                {cacheStats.corruptionEvents}
              </div>
            </div>
            <div className="flex items-center gap-1.5 pt-0.5">
              <select
                aria-label="RAM Cache Budget"
                data-testid="cache-budget-select"
                value={Math.round(cacheStats.ramBudgetBytes / (1024 * 1024))}
                onChange={(e) => {
                  const cache = AdaptiveCacheManager.getInstance();
                  cache.setBudgetMB(Number(e.target.value));
                  setCacheStats(cache.getStats());
                }}
                className="bg-black/40 border border-white/15 rounded px-1.5 py-0.5 text-[11px] text-slate-200"
              >
                <option value={0}>0 MB (Off)</option>
                <option value={64}>64 MB</option>
                <option value={128}>128 MB</option>
                <option value={256}>256 MB</option>
                <option value={512}>512 MB</option>
              </select>
              {!confirmClearCache ? (
                <button
                  type="button"
                  data-testid="clear-disposable-cache-btn"
                  onClick={() => setConfirmClearCache(true)}
                  className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-white/10 hover:bg-white/15 text-slate-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear Disposable Cache</span>
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="confirm-clear-disposable-cache-btn"
                  onClick={async () => {
                    const cache = AdaptiveCacheManager.getInstance();
                    await cache.clearCache({ includeOpfs: true });
                    setCacheStats(cache.getStats());
                    setConfirmClearCache(false);
                    appendLog('[Cache] Cleared disposable artifact cache (guest OPFS filesystems preserved).');
                  }}
                  className="px-2 py-0.5 rounded text-[11px] bg-amber-600/80 hover:bg-amber-500 text-white cursor-pointer"
                >
                  Confirm (Preserves User Data)
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span className="break-words">{errorMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              Boot Diagnostics
            </span>
            <button
              type="button"
              onClick={() => void handleCopyLog()}
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] bg-white/10 hover:bg-white/15 text-slate-300 cursor-pointer"
            >
              {copied ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
              <span>{copied ? 'Copied' : 'Copy Log'}</span>
            </button>
          </div>

          <div
            data-testid="wasm32-boot-logs"
            className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-black/40 border border-white/10 p-2 font-mono text-[11px] text-slate-300 space-y-1"
          >
            {logs.map((line, idx) => (
              <div key={idx} className="leading-snug break-words">
                {line}
              </div>
            ))}
            <div ref={logEndRef} />
          </div>
        </aside>

        {/* Right Interactive Terminal Frame */}
        <section className="lg:col-span-3 rounded-2xl border border-white/15 bg-[#070914] overflow-hidden relative min-h-0 flex flex-col">
          {iframeActive ? (
            <iframe
              key={iframeKey}
              ref={iframeRef}
              src="/wasm32-host.html"
              title="WebLinux wasm32 Console"
              data-testid="wasm32-host-iframe"
              className="w-full h-full border-0 flex-1"
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-400 font-mono">
              {lifecycleState === 'stopped'
                ? 'Linux wasm32 runtime stopped. Click "Start Linux" to boot.'
                : 'Preparing WebAssembly-native Linux runtime...'}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
