/* WebLinux Phase 31 Service Worker — Offline-First App Shell & Safe Update Lifecycle */
'use strict';

const CACHE_PREFIX = 'weblinux-';
let CACHE_VERSION = 'v31-1';
const SHELL_CACHE_PREFIX = 'weblinux-shell-';
const RUNTIME_CACHE_PREFIX = 'weblinux-runtime-';
const MANIFEST_CACHE_PREFIX = 'weblinux-manifests-';

const DEFAULT_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
];

const RUNTIME_ASSETS = [
  './linux.js',
  './linux-worker.js',
  './disk-worker.js',
  './display.js',
  './gpu-exec.js',
  './jitcache.js',
  './vdec.js',
  './vdec-worker.js',
  './hostopen.js',
  './audio.js',
  './audio-worklet.js',
  './background.js',
  './watchdog.js',
  './plasma.js',
  './splash.js',
  './rvgpu-worker.js',
  './vrend/vrend.js',
  './vrend/vrend.wasm',
  './rv.sha256',
  './wasm32-host.html',
  './wasm32-provider.js',
  './runtime/vmlinux-wasm64_nommu.wasm',
  './runtime/initramfs-wasm64_nommu.cpio.gz',
];

const DEFAULT_MANIFEST_ASSETS = [
  './manifests/debian.json',
  './manifests/ubuntu.json',
  './manifests/arch.json',
  './manifests/fedora.json',
  './manifests/kali-lab.json',
  './manifests/debian-wasm32.json',
  './manifests/ubuntu-wasm32.json',
  './manifests/arch-wasm32.json',
  './manifests/fedora-wasm32.json',
  './manifests/opensuse-wasm32.json',
  './manifests/alpine-wasm32.json',
];

function isCacheableResponse(res) {
  return Boolean(res && res.ok && res.status === 200 && res.type === 'basic');
}

async function loadPrecacheManifest() {
  try {
    const res = await fetch('./precache-manifest.json', { cache: 'no-store' });
    if (res && res.ok) {
      const data = await res.json();
      if (data && typeof data.version === 'string' && Array.isArray(data.shellAssets)) {
        CACHE_VERSION = data.version;
        return data.shellAssets;
      }
    }
  } catch {
    // Fallback to default shell list when precache-manifest.json is unavailable
  }
  return DEFAULT_SHELL_ASSETS;
}

async function cacheIndividually(cache, urls) {
  await Promise.all(
    urls.map(async (url) => {
      try {
        const res = await fetch(url, { cache: 'no-cache' });
        if (isCacheableResponse(res)) {
          await cache.put(url, res);
        }
      } catch {
        // Non-fatal: individual optional assets are skipped without aborting SW install
      }
    })
  );
}

self.addEventListener('install', (event) => {
  // Never call skipWaiting() automatically here so active Linux sessions are never disrupted.
  event.waitUntil(
    (async () => {
      const shellAssets = await loadPrecacheManifest();
      const shellCache = await caches.open(SHELL_CACHE_PREFIX + CACHE_VERSION);
      const runtimeCache = await caches.open(RUNTIME_CACHE_PREFIX + CACHE_VERSION);
      const manifestCache = await caches.open(MANIFEST_CACHE_PREFIX + CACHE_VERSION);
      await cacheIndividually(shellCache, shellAssets);
      await cacheIndividually(runtimeCache, RUNTIME_ASSETS);
      await cacheIndividually(manifestCache, DEFAULT_MANIFEST_ASSETS);
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      await loadPrecacheManifest();
      const keep = new Set([
        SHELL_CACHE_PREFIX + CACHE_VERSION,
        RUNTIME_CACHE_PREFIX + CACHE_VERSION,
        MANIFEST_CACHE_PREFIX + CACHE_VERSION,
      ]);
      const keys = await caches.keys();
      await Promise.all(
        keys.map((key) => {
          if (key.startsWith(CACHE_PREFIX) && !keep.has(key)) {
            return caches.delete(key);
          }
          return Promise.resolve(false);
        })
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  const msg = event.data || {};
  if (msg.type === 'ACTIVATE_UPDATE') {
    self.skipWaiting();
    return;
  }
  if (msg.type === 'GET_PWA_STATUS') {
    event.waitUntil(
      (async () => {
        const keys = await caches.keys();
        const shellKey = keys.find((k) => k.startsWith(SHELL_CACHE_PREFIX)) || null;
        const runtimeKey = keys.find((k) => k.startsWith(RUNTIME_CACHE_PREFIX)) || null;
        const manifestKey = keys.find((k) => k.startsWith(MANIFEST_CACHE_PREFIX)) || null;
        const shellCount = shellKey ? (await (await caches.open(shellKey)).keys()).length : 0;
        const runtimeCount = runtimeKey ? (await (await caches.open(runtimeKey)).keys()).length : 0;
        const manifestKeys = manifestKey ? await (await caches.open(manifestKey)).keys() : [];
        const replyPort = event.ports && event.ports[0];
        const payload = {
          type: 'PWA_STATUS',
          version: CACHE_VERSION,
          shellCached: shellCount > 0,
          shellCount,
          runtimeCached: runtimeCount >= 18,
          runtimeCount,
          cachedManifests: manifestKeys.map((r) => new URL(r.url).pathname),
        };
        if (replyPort) replyPort.postMessage(payload);
        else if (event.source) event.source.postMessage(payload);
      })()
    );
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  // Critical: preserve HTTP Range requests & OPFS /disk/ pipeline completely unmodified
  if (request.headers.has('range')) return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/disk/')) return;
  if (url.pathname.endsWith('/sw.js') || url.pathname.endsWith('/precache-manifest.json')) return;

  // 1. Navigation requests: network-first with cached app shell fallback
  if (request.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const networkRes = await fetch(request);
          if (isCacheableResponse(networkRes)) {
            const cache = await caches.open(SHELL_CACHE_PREFIX + CACHE_VERSION);
            await cache.put('./index.html', networkRes.clone());
          }
          return networkRes;
        } catch {
          const cache = await caches.open(SHELL_CACHE_PREFIX + CACHE_VERSION);
          const cached = (await cache.match('./index.html')) || (await cache.match('./'));
          if (cached) return cached;
          return new Response(
            '<!doctype html><html><body style="background:#090a0f;color:#e2e8f0;font-family:sans-serif;padding:2rem"><h2>Web Linux is Offline</h2><p>The application shell has not been cached yet. Connect to the internet once to install offline assets.</p></body></html>',
            { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
          );
        }
      })()
    );
    return;
  }

  // 2. Distribution manifests: network-first with validated cached fallback
  if (url.pathname.includes('/manifests/') && url.pathname.endsWith('.json')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(MANIFEST_CACHE_PREFIX + CACHE_VERSION);
        try {
          const networkRes = await fetch(request);
          if (isCacheableResponse(networkRes)) {
            await cache.put(request, networkRes.clone());
          }
          return networkRes;
        } catch {
          const cached = await cache.match(request);
          if (cached) return cached;
          return new Response(JSON.stringify({ error: 'Manifest unavailable offline' }), {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          });
        }
      })()
    );
    return;
  }

  // 3. Versioned static bundles (/assets/*) and runtime assets: cache-first with network fallback
  event.respondWith(
    (async () => {
      const targetCacheName =
        url.pathname.includes('/assets/') || url.pathname.includes('/icons/')
          ? SHELL_CACHE_PREFIX + CACHE_VERSION
          : RUNTIME_CACHE_PREFIX + CACHE_VERSION;
      const cache = await caches.open(targetCacheName);
      const cached = await cache.match(request);
      if (cached) return cached;
      const networkRes = await fetch(request);
      if (isCacheableResponse(networkRes)) {
        await cache.put(request, networkRes.clone());
      }
      return networkRes;
    })()
  );
});
