import { useState, useEffect, useCallback, useRef } from 'react';

export interface PwaStorageInfo {
  usageBytes: number;
  quotaBytes: number;
  availableBytes: number;
  opfsDiskBytes: number;
  opfsDiskFiles: string[];
  persisted: boolean | null;
  lowStorageWarning: boolean;
}

export interface PwaState {
  isStandalone: boolean;
  isOnline: boolean;
  canInstall: boolean;
  installOutcome: 'accepted' | 'dismissed' | 'unavailable' | null;
  swSupported: boolean;
  swState: 'unsupported' | 'registering' | 'active' | 'update_ready' | 'error';
  swError: string | null;
  cacheVersion: string | null;
  shellCached: boolean;
  runtimeCached: boolean;
  cachedManifests: string[];
  storage: PwaStorageInfo;
}

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePwaManager(isGuestSessionActive: boolean) {
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);
  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);

  const [state, setState] = useState<PwaState>(() => ({
    isStandalone:
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true),
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    canInstall: false,
    installOutcome: null,
    swSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    swState: typeof navigator !== 'undefined' && 'serviceWorker' in navigator ? 'registering' : 'unsupported',
    swError: null,
    cacheVersion: null,
    shellCached: false,
    runtimeCached: false,
    cachedManifests: [],
    storage: {
      usageBytes: 0,
      quotaBytes: 0,
      availableBytes: 0,
      opfsDiskBytes: 0,
      opfsDiskFiles: [],
      persisted: null,
      lowStorageWarning: false,
    },
  }));

  const refreshStorage = useCallback(async () => {
    try {
      let usageBytes = 0;
      let quotaBytes = 0;
      let persisted: boolean | null = null;
      if (navigator.storage?.estimate) {
        const est = await navigator.storage.estimate();
        usageBytes = est.usage || 0;
        quotaBytes = est.quota || 0;
      }
      if (navigator.storage?.persisted) {
        persisted = await navigator.storage.persisted();
      }
      const opfsDiskFiles: string[] = [];
      let opfsDiskBytes = 0;
      if (navigator.storage?.getDirectory) {
        try {
          const root = await navigator.storage.getDirectory();
          for await (const [name, handle] of (root as any).entries()) {
            if (handle.kind === 'file' && !name.startsWith('jitcache-')) {
              opfsDiskFiles.push(name);
              try {
                const file = await handle.getFile();
                opfsDiskBytes += file.size || 0;
              } catch {
                // Locked by active SyncAccessHandle in disk-worker
              }
            }
          }
        } catch {
          // OPFS unavailable
        }
      }
      const availableBytes = Math.max(0, quotaBytes - usageBytes);
      const lowStorageWarning = quotaBytes > 0 && (usageBytes / quotaBytes > 0.85 || availableBytes < 512 * 1024 * 1024);
      setState((prev) => ({
        ...prev,
        storage: {
          usageBytes,
          quotaBytes,
          availableBytes,
          opfsDiskBytes,
          opfsDiskFiles,
          persisted,
          lowStorageWarning,
        },
      }));
    } catch {
      // Ignore storage estimate errors
    }
  }, []);

  const querySwCacheStatus = useCallback(async (reg?: ServiceWorkerRegistration | null) => {
    const target = reg?.active || navigator.serviceWorker?.controller;
    if (!target) return;
    try {
      const channel = new MessageChannel();
      const reply = await new Promise<any>((resolve) => {
        const timer = setTimeout(() => resolve(null), 1500);
        channel.port1.onmessage = (ev) => {
          clearTimeout(timer);
          resolve(ev.data);
        };
        target.postMessage({ type: 'GET_PWA_STATUS' }, [channel.port2]);
      });
      if (reply && reply.type === 'PWA_STATUS') {
        setState((prev) => ({
          ...prev,
          cacheVersion: reply.version || prev.cacheVersion,
          shellCached: Boolean(reply.shellCached),
          runtimeCached: Boolean(reply.runtimeCached),
          cachedManifests: Array.isArray(reply.cachedManifests) ? reply.cachedManifests : [],
        }));
      }
    } catch {
      // Non-fatal
    }
  }, []);

  useEffect(() => {
    const onOnline = () => setState((p) => ({ ...p, isOnline: true }));
    const onOffline = () => setState((p) => ({ ...p, isOnline: false }));
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      deferredPromptRef.current = e as BeforeInstallPromptEvent;
      setState((p) => ({ ...p, canInstall: true }));
    };
    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setState((p) => ({ ...p, canInstall: false, isStandalone: true, installOutcome: 'accepted' }));
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    let regCancelled = false;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('./sw.js', { scope: './' })
        .then((reg) => {
          if (regCancelled) return;
          registrationRef.current = reg;
          const updateSwState = () => {
            if (reg.waiting) {
              setState((p) => ({ ...p, swState: 'update_ready' }));
            } else if (reg.active) {
              setState((p) => ({ ...p, swState: 'active' }));
              querySwCacheStatus(reg);
            }
          };
          updateSwState();
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                setState((p) => ({ ...p, swState: 'update_ready' }));
              } else if (nw.state === 'activated') {
                setState((p) => ({ ...p, swState: 'active' }));
                querySwCacheStatus(reg);
              }
            });
          });
        })
        .catch((err) => {
          if (!regCancelled) {
            setState((p) => ({ ...p, swState: 'error', swError: err?.message || String(err) }));
          }
        });
    }

    refreshStorage();
    return () => {
      regCancelled = true;
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [querySwCacheStatus, refreshStorage]);

  const promptInstall = useCallback(async () => {
    const promptEvt = deferredPromptRef.current;
    if (!promptEvt) {
      setState((p) => ({ ...p, installOutcome: 'unavailable' }));
      return 'unavailable' as const;
    }
    await promptEvt.prompt();
    const { outcome } = await promptEvt.userChoice;
    deferredPromptRef.current = null;
    setState((p) => ({
      ...p,
      canInstall: false,
      installOutcome: outcome,
      isStandalone: outcome === 'accepted' ? true : p.isStandalone,
    }));
    return outcome;
  }, []);

  const requestPersistence = useCallback(async () => {
    if (!navigator.storage?.persist) return false;
    try {
      const granted = await navigator.storage.persist();
      await refreshStorage();
      return granted;
    } catch {
      return false;
    }
  }, [refreshStorage]);

  const applyUpdate = useCallback(async () => {
    if (isGuestSessionActive) {
      return { applied: false, reason: 'Active Linux session protected; shut down guest before applying update.' };
    }
    const waiting = registrationRef.current?.waiting;
    if (!waiting) {
      return { applied: false, reason: 'No pending update waiting.' };
    }
    await new Promise<void>((resolve) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true });
      waiting.postMessage({ type: 'ACTIVATE_UPDATE' });
      setTimeout(resolve, 2500);
    });
    window.location.reload();
    return { applied: true };
  }, [isGuestSessionActive]);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      (window as any).weblinuxPwa = {
        getState: () => state,
        promptInstall,
        requestPersistence,
        applyUpdate,
        refreshStorage,
      };
    }
  }, [state, promptInstall, requestPersistence, applyUpdate, refreshStorage]);

  return {
    pwaState: state,
    promptInstall,
    requestPersistence,
    applyUpdate,
    refreshStorage,
  };
}
