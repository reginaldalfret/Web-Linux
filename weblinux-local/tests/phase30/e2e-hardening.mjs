import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import desktopReadiness from '../helpers/desktop-readiness.js';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = 'http://localhost:3000/';

async function bootDebian(url, label) {
  const userDataDir = path.join('D:\\weblinux-disks\\phase23-startup-optimization', '.edge-profile-debian');
  const browser = await chromium.launchPersistentContext(userDataDir, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check'],
  });
  try {
    const page = browser.pages()[0] || (await browser.newPage());
    const consoleLogs = [];
    page.on('console', (m) => consoleLogs.push(m.text()));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });
    const t0 = Date.now();
    await page.click('button:has-text("Debian Linux")');
    await desktopReadiness.waitForDesktopReady(page, {
      chrootCmd: 'debian',
      timeoutMs: 180000,
      settleAfterReadyMs: 800,
    });
    const bootMs = Date.now() - t0;

    const state = await page.evaluate(async (cLogs) => {
      const a = window.weblinuxAdapter;
      const caps = a?.probeCapabilities ? await a.probeCapabilities() : null;
      return {
        status: a?.status || null,
        netConnectedFn: window.linuxOs?.net_connected ? window.linuxOs.net_connected() : null,
        jitStats: window.linuxOs?.jit?.stats ? window.linuxOs.jit.stats() : null,
        jitCacheStats: window.jitcache?.stats || null,
        caps,
        networkLogLines: cLogs.filter((l) => l.includes('[Network]') || l.includes('rvRelay')),
      };
    }, consoleLogs);

    await page.evaluate(async () => {
      if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
    });
    const afterShutdown = await page.evaluate(() => ({
      networkConnected: window.weblinuxAdapter?.status?.networkConnected,
      state: window.weblinuxAdapter?.status?.state,
    }));

    return { label, bootMs, state, afterShutdown };
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }
}

async function main() {
  const results = {};

  // 1. Default offline boot (no explicit relay)
  const offline = await bootDebian(BASE_URL, 'default-offline');
  assert.equal(offline.state.status.networkConnected, false, 'Default boot must have networkConnected=false');
  assert.equal(offline.state.netConnectedFn, false, 'Default boot must not open relay WebSocket');
  assert.equal(offline.state.caps.webAssembly.status, 'SUPPORTED');
  assert.equal(offline.state.caps.wasm64Memory64.status, 'SUPPORTED');
  assert.equal(offline.state.caps.sharedArrayBuffer.status, 'SUPPORTED');
  assert.equal(offline.state.caps.crossOriginIsolated.status, 'SUPPORTED');
  assert.equal(offline.afterShutdown.networkConnected, false);
  results.offlineDefault = offline;

  // 2. Explicit local loopback opt-in (?netRelay=ws://127.0.0.1:8081&allowLocalRelay=1)
  const optIn = await bootDebian(`${BASE_URL}?netRelay=ws://127.0.0.1:8081&allowLocalRelay=1`, 'explicit-local-relay');
  assert.equal(optIn.state.status.networkConnected, true, 'Explicit local relay should connect');
  assert.equal(optIn.state.netConnectedFn, true);
  assert.equal(optIn.afterShutdown.networkConnected, false, 'Shutdown must clear networkConnected');
  results.explicitLocalRelay = optIn;

  // 3. Un-opted-in loopback rejection (?netRelay=ws://127.0.0.1:8081 without allowLocalRelay=1)
  const rejected = await bootDebian(`${BASE_URL}?netRelay=ws://127.0.0.1:8081`, 'rejected-loopback');
  assert.equal(rejected.state.status.networkConnected, false, 'Loopback without allowLocalRelay must be rejected');
  assert.equal(rejected.state.netConnectedFn, false);
  assert.equal(rejected.state.networkLogLines.some((l) => l.includes('rvRelay connected')), false);
  results.rejectedLoopback = rejected;

  fs.writeFileSync('D:\\weblinux-disks\\phase30-kde-gpu-acceleration\\PHASE30-E2E-HARDENING.json', JSON.stringify(results, null, 2));
  console.log('E2E_HARDENING_PASS:', JSON.stringify({
    offlineBootMs: offline.bootMs,
    optInBootMs: optIn.bootMs,
    rejectedBootMs: rejected.bootMs,
    caps: offline.state.caps,
  }));
}

main().catch((e) => { console.error(e); process.exit(1); });
