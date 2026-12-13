'use client';

import React, { useState, useEffect } from 'react';
import './runtime/graphics';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { Landing } from './views/Landing';
import { Compatibility } from './views/Compatibility';
import { DistributionSelector } from './views/DistributionSelector';
import { DesktopSelector } from './views/DesktopSelector';
import { BootScreen } from './views/BootScreen';
import { Desktop } from './views/Desktop';
import { StorageManagement } from './views/StorageManagement';
import { BackupRestore } from './views/BackupRestore';
import { Documentation } from './views/Documentation';
import { Wasm32ConsoleView } from './views/Wasm32ConsoleView';
import { usePwaManager } from './runtime/usePwaManager';
import { PwaStatusBar } from './components/PwaStatusBar';

import {
  DistributionId,
  DesktopEnvironmentId,
  DistributionManifest,
  RuntimeStatus,
} from '../../../runtime/types';
import { WasmLinuxAdapter } from '../../../runtime/adapters/WasmLinuxAdapter';

export const App: React.FC<{ initialPage?: string }> = ({ initialPage = 'landing' }) => {
  const [currentPage, setCurrentPage] = useState<string>(initialPage);

  const navigateTo = (page: string) => {
    setCurrentPage(page);
    if (typeof window !== 'undefined' && page !== 'boot' && page !== 'desktop') {
      const targetPath = page === 'landing' ? '/' : `/${page}`;
      if (window.location.pathname !== targetPath) {
        window.history.pushState({ page }, '', targetPath);
      }
    }
  };

  useEffect(() => {
    const onPopState = () => {
      const seg = window.location.pathname.replace(/^\/+|\/+$/g, '');
      const valid = new Set(['compatibility', 'distributions', 'desktops', 'storage', 'backup', 'docs', 'wasm32']);
      setCurrentPage(valid.has(seg) ? seg : 'landing');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  const [selectedDistro, setSelectedDistro] = useState<DistributionId>('debian-firefox');
  const [selectedDesktop, setSelectedDesktop] = useState<DesktopEnvironmentId>('kde-plasma');
  const [manifests, setManifests] = useState<DistributionManifest[]>([]);
  const [runtimeStatus, setRuntimeStatus] = useState<RuntimeStatus>({
    state: 'uninitialized',
    uptimeSeconds: 0,
    allocatedMemoryMB: 0,
    workerCount: 0,
    storageUsageBytes: 0,
    networkConnected: false,
  });
  const [logs, setLogs] = useState<string[]>([]);

  const adapter = WasmLinuxAdapter.getInstance();
  const isGuestSessionActive =
    runtimeStatus.state === 'booting' ||
    runtimeStatus.state === 'running' ||
    runtimeStatus.state === 'downloading' ||
    runtimeStatus.state === 'shutting_down';
  const { pwaState, promptInstall, requestPersistence, applyUpdate } = usePwaManager(isGuestSessionActive);

  // Load distribution manifests
  useEffect(() => {
    const distroIds: DistributionId[] = [
      'debian-wasm32',
      'ubuntu-wasm32',
      'arch-wasm32',
      'opensuse-wasm32',
      'fedora-wasm32',
      'alpine-wasm32',
      'debian-firefox',
      'ubuntu-kde-epiphany',
      'arch-kde',
      'opensuse-tumbleweed-kde',
      'fedora-kde',
      'alpine-kde',
    ];
    Promise.allSettled(distroIds.map(id => adapter.loadManifest(id)))
      .then(results => {
        const loaded: DistributionManifest[] = [];
        for (const res of results) {
          if (res.status === 'fulfilled') {
            loaded.push(res.value);
          } else {
            console.warn('[Manifest Pipeline] A manifest failed to load independently:', res.reason);
          }
        }
        setManifests(loaded);
      })
      .catch(err => {
        console.error('Failed to load manifests:', err);
      });

    // Subscribe to runtime status and logs
    const unsubStatus = adapter.onStateChange(status => {
      setRuntimeStatus(status);
      if (status.state === 'running' || status.state === 'desktop_ready') {
        setCurrentPage('desktop');
      } else if (status.state === 'stopped') {
        setCurrentPage('landing');
      }
    });

    let logQueue: string[] = [];
    let serialBuffer = '';
    let logFlushTimer: ReturnType<typeof setTimeout> | null = null;
    const flushLogs = () => {
      logFlushTimer = null;
      if (serialBuffer.length > 0) {
        logQueue.push(serialBuffer);
        serialBuffer = '';
      }
      if (logQueue.length === 0) return;
      const batch = logQueue;
      logQueue = [];
      setLogs(prev => {
        const next = prev.length + batch.length > 301
          ? [...prev.slice(-(301 - Math.min(batch.length, 301))), ...batch.slice(-301)]
          : [...prev, ...batch];
        return next;
      });
    };

    const unsubLogs = adapter.onLogMessage(msg => {
      if (msg.startsWith('[')) {
        if (serialBuffer.length > 0) {
          logQueue.push(serialBuffer);
          serialBuffer = '';
        }
        logQueue.push(msg);
      } else {
        serialBuffer += msg.replace(/\r\n/g, '\n').replace(/\r/g, '');
        if (serialBuffer.includes('\n')) {
          const parts = serialBuffer.split('\n');
          serialBuffer = parts.pop() ?? '';
          for (const part of parts) {
            if (part.length > 0) logQueue.push(part);
          }
        }
      }
      if (logFlushTimer === null) {
        logFlushTimer = setTimeout(flushLogs, 120);
      }
    });

    return () => {
      unsubStatus();
      unsubLogs();
      if (logFlushTimer !== null) {
        clearTimeout(logFlushTimer);
      }
    };
  }, []);

  const resolveKdeDesktop = (id: DistributionId): DesktopEnvironmentId => {
    if (id === 'wasm32-linux' || id.endsWith('-wasm32')) return 'cli';
    if (id === 'ubuntu' || id === 'ubuntu-kde-epiphany') return 'ubuntu-kde';
    if (id === 'arch-kde') return 'arch-kde';
    if (id === 'opensuse-tumbleweed-kde') return 'opensuse-tumbleweed-kde';
    if (id === 'fedora-kde') return 'fedora-kde';
    if (id === 'alpine-kde') return 'alpine-kde';
    return 'kde-plasma';
  };

  const handleLaunch = async (overrideDistroId?: DistributionId) => {
    try {
      const distroToBoot = overrideDistroId ?? selectedDistro;
      const targetDesktop = overrideDistroId ? resolveKdeDesktop(overrideDistroId) : selectedDesktop;

      if (distroToBoot === 'wasm32-linux' || distroToBoot.endsWith('-wasm32')) {
        setSelectedDistro(distroToBoot);
        setSelectedDesktop('cli');
        setCurrentPage('wasm32');
        return;
      }

      setCurrentPage('boot');
      setLogs([]);

      // Allow next paint cycle so #screen and #display are in DOM
      await new Promise(r => requestAnimationFrame(() => r(undefined)));

      // 1. Initialize runtime
      await adapter.initialize();

      // 2. Load chosen manifest (reuse preloaded manifest when available)
      const manifestId =
        distroToBoot === 'ubuntu' && targetDesktop === 'ubuntu-gnome'
          ? 'ubuntu-gnome'
          : distroToBoot === 'ubuntu' && targetDesktop === 'ubuntu-kde'
          ? 'ubuntu-kde'
          : distroToBoot;
      const activeManifest = manifests.find((m) => m.id === manifestId) || await adapter.loadManifest(manifestId as DistributionId);

      // Check validation policy: do not allow booting placeholder or unvalidated images
      if (
        activeManifest.validationStatus !== 'validated' &&
        activeManifest.id !== 'ubuntu' &&
        activeManifest.id !== 'ubuntu-gnome' &&
        activeManifest.id !== 'ubuntu-kde' &&
        activeManifest.id !== 'ubuntu-kde-epiphany' &&
        activeManifest.id !== 'debian-firefox' &&
        activeManifest.id !== 'arch-kde' &&
        activeManifest.id !== 'opensuse-tumbleweed-kde' &&
        activeManifest.id !== 'fedora-kde' &&
        activeManifest.id !== 'alpine-kde'
      ) {
        throw new Error(
          `${activeManifest.name} is currently an unvalidated port (status: ${activeManifest.validationStatus.toUpperCase()}). To protect your environment, only validated distributions (Debian GNU/Linux 13) can be launched.`
        );
      }

      // 3. Pre-flight download assets and cryptographically verify SHA-256
      await adapter.downloadAssets(activeManifest);

      // 4. Boot kernel
      const screenCanvas = (document.getElementById('screen') as HTMLCanvasElement) || document.createElement('canvas');
      const displayContainer = document.getElementById('display') || document.createElement('div');

      const urlParams = new URLSearchParams(window.location.search);
      const explicitRelay =
        urlParams.get('netRelay') ||
        (localStorage.getItem('weblinux.enableNetworking') === '1'
          ? localStorage.getItem('weblinux.netRelayUri') || undefined
          : undefined);
      const allowLocalLoopback =
        urlParams.get('allowLocalRelay') === '1' ||
        localStorage.getItem('weblinux.allowLocalLoopback') === '1';

      await adapter.boot({
        manifest: activeManifest,
        desktop: targetDesktop,
        enableAudio: true,
        enableNetworking: Boolean(explicitRelay),
        networkRelayUri: explicitRelay,
        allowLocalLoopback,
        enableGpu: true,
        gpuExecutor: 'vrend',
        autostartDesktop: targetDesktop !== 'cli',
        screenCanvas,
        displayContainer,
      });

    } catch (err: any) {
      console.error('Launch sequence encountered an error:', err);
      // BootScreen will display error log
    }
  };

  const handleShutdown = async () => {
    await adapter.shutdown();
  };

  const currentManifest = manifests.find(m => m.id === selectedDistro) || {
    id: 'debian',
    name: 'Debian GNU/Linux (Trixie)',
    releaseVersion: '13 / trixie',
    architecture: 'riscv64',
    kernelCompatibility: 'linux-wasm64_nommu-6.1',
    defaultDesktop: 'kde-plasma',
    supportedDesktops: ['kde-plasma', 'gnome', 'xfce'],
    packageManager: 'apt',
    filesystemLayout: { rootMount: '/debian', homeMount: '/root' },
    imageSource: {
      baseUri: 'https://disk.plasmaontheweb.com/disk/',
      chunkSize: 1048576,
      totalSizeBytes: 8589934592,
      id: '21dd6321337e178c4ac19c27d790403a',
    },
    integrity: { chunksCount: 8192 },
    runtimeRequirements: {
      minMemoryMB: 4096,
      recommendedMemoryMB: 8192,
      minCores: 4,
      recommendedCores: 8,
      requiresSharedArrayBuffer: true,
      requiresCrossOriginIsolated: true,
      requiresWebGL2: true,
      requiresOPFS: true,
      estimatedDiskMB: 2048,
    },
    licensing: {
      baseLicense: 'GPL-2.0-or-later',
      redistributionAllowed: true,
      licenseDocUrl: '/docs/LICENSING.md',
    },
    validationStatus: 'validated',
    notes: 'Primary validated tier.',
  };

  const isViewportLocked =
    currentPage === 'landing' ||
    currentPage === 'compatibility' ||
    currentPage === 'docs' ||
    currentPage === 'storage' ||
    currentPage === 'boot' ||
    currentPage === 'desktop' ||
    currentPage === 'wasm32';

  return (
    <div className={`flex flex-col bg-[#090a0f] text-slate-100 ${isViewportLocked ? 'h-screen w-screen overflow-hidden' : 'min-h-screen'}`}>
      {currentPage !== 'desktop' && currentPage !== 'boot' && currentPage !== 'wasm32' && (
        <PwaStatusBar
          pwa={pwaState}
          isGuestActive={isGuestSessionActive}
          onInstall={() => { void promptInstall(); }}
          onRequestPersist={() => { void requestPersistence(); }}
          onApplyUpdate={() => { void applyUpdate(); }}
        />
      )}
      {/* Navbar: hidden on landing, features, docs, about, and active full desktop session */}
      {currentPage !== 'desktop' && currentPage !== 'landing' && currentPage !== 'compatibility' && currentPage !== 'docs' && currentPage !== 'storage' && currentPage !== 'wasm32' && (
        <Navbar
          onNavigate={(page) => navigateTo(page)}
          overlay={currentPage === 'boot'}
        />
      )}

      {/* Main Page Content */}
      <main className="flex-1 min-h-0 flex flex-col">
        {currentPage === 'landing' && (
          <Landing
            onNavigate={(page) => navigateTo(page)}
            onSelectDistro={(id) => {
              const distroId = id as DistributionId;
              setSelectedDistro(distroId);
              setSelectedDesktop(resolveKdeDesktop(distroId));
              handleLaunch(distroId);
            }}
            manifests={manifests}
          />
        )}

        {currentPage === 'compatibility' && (
          <Compatibility
            onNavigate={(page) => navigateTo(page)}
          />
        )}

        {currentPage === 'distributions' && (
          <DistributionSelector
            manifests={manifests}
            selectedDistro={selectedDistro}
            onSelect={(id) => {
              setSelectedDistro(id);
              setSelectedDesktop(resolveKdeDesktop(id));
            }}
            onProceed={() => handleLaunch()}
          />
        )}

        {currentPage === 'desktops' && (
          <DesktopSelector
            selectedDistro={selectedDistro}
            selectedDesktop={selectedDesktop}
            onSelect={(id) => setSelectedDesktop(id)}
            onLaunch={handleLaunch}
          />
        )}

        {currentPage === 'wasm32' && (
          <Wasm32ConsoleView
            manifest={currentManifest}
            onExit={() => navigateTo('landing')}
          />
        )}

        {/* Persistent Desktop / Boot Viewport */}
        {(currentPage === 'boot' || currentPage === 'desktop') && (
          <div className="relative flex-1 min-h-0 w-full h-full flex flex-col overflow-hidden">
            {currentPage === 'boot' && (
              <div className="absolute inset-0 z-50 overflow-hidden">
                <BootScreen
                  manifest={currentManifest}
                  logs={logs}
                  onCancel={handleShutdown}
                />
              </div>
            )}
            <div className={currentPage === 'boot' ? 'invisible pointer-events-none flex-1 min-h-0' : 'flex-1 min-h-0 w-full h-full'}>
              <Desktop
                manifest={currentManifest}
                desktop={selectedDesktop}
                runtimeStatus={runtimeStatus}
                onShutdown={handleShutdown}
                logs={logs}
              />
            </div>
          </div>
        )}

        {currentPage === 'storage' && (
          <StorageManagement onNavigate={(page) => setCurrentPage(page)} />
        )}

        {currentPage === 'backup' && <BackupRestore />}

        {currentPage === 'docs' && (
          <Documentation onNavigate={(page) => setCurrentPage(page)} />
        )}
      </main>

      {/* Footer: hidden on single-page landing, boot, and desktop views */}
      {!isViewportLocked && <Footer />}
    </div>
  );
};
