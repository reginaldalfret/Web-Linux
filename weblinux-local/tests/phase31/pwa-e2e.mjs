#!/usr/bin/env node
/**
 * WebLinux Phase 31 — PWA & Offline-First End-to-End Verification (Microsoft Edge)
 */

import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');
const desktopReadiness = require('E:/Web-Linux/weblinux-local/tests/helpers/desktop-readiness.js');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = process.env.WEBLINUX_URL || 'http://localhost:3000/';
const OUT_PATH = 'D:\\weblinux-disks\\phase31-pwa\\PHASE31-E2E-RESULTS.json';
const PROFILE_DIR = 'D:\\weblinux-disks\\phase31-pwa\\.edge-pwa-profile';

async function main() {
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.rmSync(PROFILE_DIR, { recursive: true, force: true });
  fs.mkdirSync(PROFILE_DIR, { recursive: true });

  const results = {
    timestamp: new Date().toISOString(),
    baseUrl: BASE_URL,
    browser: 'Microsoft Edge (Chromium)',
    status: 'running',
    tests: {},
    timingsMs: {},
    runtime: {},
    errors: [],
  };

  const browser = await chromium.launchPersistentContext(PROFILE_DIR, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1620,980'],
  });

  try {
    const page = browser.pages()[0] || (await browser.newPage());
    const consoleErrors = [];
    page.on('pageerror', (err) => consoleErrors.push(err.message));

    // 1. Initial Online Visit & Service Worker Activation
    const tColdNav = Date.now();
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });
    results.timingsMs.coldPageLoadMs = Date.now() - tColdNav;

    // Wait for SW active + shellCached + runtimeCached
    const swDeadline = Date.now() + 45000;
    let pwaState = null;
    while (Date.now() < swDeadline) {
      pwaState = await page.evaluate(() => window.weblinuxPwa?.getState?.() || null);
      if (pwaState && pwaState.swState === 'active' && pwaState.shellCached && pwaState.runtimeCached) {
        break;
      }
      await page.waitForTimeout(250);
    }
    assert.ok(pwaState, 'window.weblinuxPwa must be exposed');
    assert.equal(pwaState.swState, 'active', `Expected active SW, got ${pwaState.swState}`);
    assert.equal(pwaState.shellCached, true, 'App shell must be cached');
    assert.equal(pwaState.runtimeCached, true, 'Runtime core assets must be cached');

    const envCheck = await page.evaluate(() => ({
      crossOriginIsolated: window.crossOriginIsolated,
      hasSharedArrayBuffer: typeof SharedArrayBuffer === 'function',
      hasServiceWorkerController: Boolean(navigator.serviceWorker?.controller),
      statusBarText: document.querySelector('[data-testid="pwa-status-bar"]')?.textContent || document.body.innerText.slice(0, 600),
    }));
    assert.equal(envCheck.crossOriginIsolated, true, 'crossOriginIsolated must be true');
    assert.equal(envCheck.hasSharedArrayBuffer, true, 'SharedArrayBuffer must be available');
    assert.ok(pwaState.storage.quotaBytes > 0, 'Storage quota must be > 0');

    // Reload once so the activated SW controls the page cleanly
    const tWarmNav = Date.now();
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });
    results.timingsMs.warmPageLoadMs = Date.now() - tWarmNav;

    const controlled = await page.evaluate(() => Boolean(navigator.serviceWorker?.controller));
    assert.equal(controlled, true, 'Page should be controlled by SW after reload');

    results.tests.initialInstallAndPrecache = {
      pass: true,
      swState: pwaState.swState,
      cacheVersion: pwaState.cacheVersion,
      shellCached: pwaState.shellCached,
      runtimeCached: pwaState.runtimeCached,
      cachedManifests: pwaState.cachedManifests,
      crossOriginIsolated: envCheck.crossOriginIsolated,
      hasSharedArrayBuffer: envCheck.hasSharedArrayBuffer,
      controlledAfterReload: controlled,
      storageQuotaBytes: pwaState.storage.quotaBytes,
      storageUsageBytes: pwaState.storage.usageBytes,
    };

    // 2. HTTP Range Request & /disk/ Bypass Verification
    const rangeResult = await page.evaluate(async () => {
      const res = await fetch('/disk/debian-13-firefox/manifest.json', {
        headers: { Range: 'bytes=0-127' },
      });
      const buf = await res.arrayBuffer();
      const cacheNames = await caches.keys();
      let diskCached = false;
      for (const name of cacheNames) {
        const c = await caches.open(name);
        const keys = await c.keys();
        if (keys.some((r) => r.url.includes('/disk/'))) {
          diskCached = true;
        }
      }
      return {
        status: res.status,
        contentRange: res.headers.get('content-range'),
        byteLength: buf.byteLength,
        diskCached,
      };
    });
    assert.equal(rangeResult.status, 206, `Expected 206 Partial Content, got ${rangeResult.status}`);
    assert.match(rangeResult.contentRange || '', /^bytes 0-127\/\d+$/, `Invalid Content-Range: ${rangeResult.contentRange}`);
    assert.equal(rangeResult.byteLength, 128, 'Range response must be 128 bytes');
    assert.equal(rangeResult.diskCached, false, '/disk/ must never be stored in SW CacheStorage');
    results.tests.httpRangeAndDiskBypass = { pass: true, ...rangeResult };

    // 3. Offline Reload & Offline Asset Availability
    await browser.setOffline(true);
    const tOfflineNav = Date.now();
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });
    results.timingsMs.offlineReloadMs = Date.now() - tOfflineNav;

    const offlineCheck = await page.evaluate(async () => {
      const pwa = window.weblinuxPwa?.getState?.();
      const wasmRes = await fetch('/runtime/vmlinux-wasm64_nommu.wasm');
      const initrdRes = await fetch('/runtime/initramfs-wasm64_nommu.cpio.gz');
      const linuxJsRes = await fetch('/linux.js');
      const manifestRes = await fetch('/manifests/debian.json');
      return {
        isOnline: pwa?.isOnline,
        swState: pwa?.swState,
        crossOriginIsolated: window.crossOriginIsolated,
        wasmOk: wasmRes.ok,
        wasmSize: Number(wasmRes.headers.get('content-length') || (await wasmRes.arrayBuffer()).byteLength),
        initrdOk: initrdRes.ok,
        linuxJsOk: linuxJsRes.ok,
        manifestOk: manifestRes.ok,
      };
    });
    assert.equal(offlineCheck.isOnline, false, 'PWA state must report isOnline=false when offline');
    assert.equal(offlineCheck.crossOriginIsolated, true, 'crossOriginIsolated must remain true offline');
    assert.equal(offlineCheck.wasmOk, true, 'Kernel WASM must serve offline from SW cache');
    assert.equal(offlineCheck.initrdOk, true, 'Initramfs must serve offline from SW cache');
    assert.equal(offlineCheck.linuxJsOk, true, 'linux.js must serve offline from SW cache');
    assert.equal(offlineCheck.manifestOk, true, 'debian.json manifest must serve offline from SW cache');
    results.tests.offlineReloadAndAssets = { pass: true, ...offlineCheck };

    await browser.setOffline(false);

    // 4. Live Debian Boot, Active-Session Update Protection, & Persistence Check
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });

    const tBoot = Date.now();
    await page.click('button:has-text("Debian Linux")');
    const ready = await desktopReadiness.waitForDesktopReady(page, {
      chrootCmd: 'debian',
      timeoutMs: 180000,
      settleAfterReadyMs: 1000,
    });
    results.timingsMs.debianBootMs = Date.now() - tBoot;

    const sessionCheck = await page.evaluate(async () => {
      const updateAttempt = await window.weblinuxPwa.applyUpdate();
      const persistGranted = await window.weblinuxPwa.requestPersistence();
      await window.weblinuxPwa.refreshStorage();
      const pwaAfter = window.weblinuxPwa.getState();
      const adapterStatus = window.weblinuxAdapter?.status || {};
      return {
        updateAttempt,
        persistGranted,
        pwaAfter,
        displayBackend: window.rvDisplay?.backend?.() || null,
        gpuStats: window.rvGpu?.stats || null,
        jitStats: window.linuxOs?.jit?.stats ? window.linuxOs.jit.stats() : null,
        networkConnected: Boolean(adapterStatus.networkConnected),
      };
    });

    assert.equal(sessionCheck.updateAttempt.applied, false, 'applyUpdate must be blocked during active guest session');
    assert.equal(sessionCheck.networkConnected, false, 'Guest network must remain disabled by default');

    results.tests.activeSessionProtectionAndBoot = {
      pass: true,
      bootMs: results.timingsMs.debianBootMs,
      firstRenderedFrameMs: ready?.milestones?.firstRenderedFrame?.elapsedMs ?? null,
      updateBlockedDuringSession: sessionCheck.updateAttempt,
      persistGranted: sessionCheck.persistGranted,
      networkConnected: sessionCheck.networkConnected,
      displayBackend: sessionCheck.displayBackend,
    };
    results.runtime = {
      gpuStats: sessionCheck.gpuStats,
      jitStats: sessionCheck.jitStats,
      storage: sessionCheck.pwaAfter.storage,
    };

    const tShut = Date.now();
    await page.evaluate(async () => {
      if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
    });
    results.timingsMs.shutdownMs = Date.now() - tShut;

    results.consoleErrors = consoleErrors;
    results.status = 'ok';
  } catch (err) {
    results.status = 'error';
    results.errors.push(err?.stack || err?.message || String(err));
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }

  fs.writeFileSync(OUT_PATH, JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
  process.exit(results.status === 'ok' ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
