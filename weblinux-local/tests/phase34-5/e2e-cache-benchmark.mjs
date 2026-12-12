import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3100/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-5/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-5/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const DISTROS = [
  { id: 'debian-wasm32', card: 'Debian Linux (wasm32)', osMarker: 'ID=debian', shot: '02-debian-cache.png' },
  { id: 'ubuntu-wasm32', card: 'Ubuntu 24.04 (wasm32)', osMarker: 'ID=ubuntu' },
  { id: 'arch-wasm32', card: 'Arch Linux (wasm32)', osMarker: 'ID=arch' },
  { id: 'fedora-wasm32', card: 'Fedora 41 (wasm32)', osMarker: 'ID=fedora' },
  { id: 'opensuse-wasm32', card: 'openSUSE (wasm32)', osMarker: 'ID="opensuse-tumbleweed"' },
  { id: 'alpine-wasm32', card: 'Alpine 3.21 (wasm32)', osMarker: 'ID=alpine', shot: '03-alpine-cache.png' },
];

const CONFIGS = [
  { id: 'A', label: 'Native browser only (no-store, RAM off, OPFS off)', cfg: { fetchCache: 'no-store', ramEnabled: false, opfsEnabled: false, ramBudgetMB: 0 } },
  { id: 'B', label: 'Browser HTTP/SW cache (force-cache, RAM off, OPFS off)', cfg: { fetchCache: 'force-cache', ramEnabled: false, opfsEnabled: false, ramBudgetMB: 0 } },
  { id: 'C', label: 'Browser + OPFS cache (RAM off, OPFS on)', cfg: { fetchCache: 'force-cache', ramEnabled: false, opfsEnabled: true, ramBudgetMB: 0 } },
  { id: 'D', label: 'Browser + RAM cache (RAM 256MB, OPFS off)', cfg: { fetchCache: 'force-cache', ramEnabled: true, opfsEnabled: false, ramBudgetMB: 256 } },
  { id: 'E', label: 'Full Adaptive Cache (RAM 256MB + OPFS on)', cfg: { fetchCache: 'force-cache', ramEnabled: true, opfsEnabled: true, ramBudgetMB: 256 } },
];

function summarize(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const median = s[Math.floor(s.length / 2)];
  const p95 = s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)];
  return { trials: arr, coldMs: arr[0], warmTrials: arr.slice(1), medianMs: median, p95Ms: p95, minMs: s[0], maxMs: s[s.length - 1] };
}

async function waitForState(page, prefix, timeoutMs = 45000) {
  await page.waitForFunction(
    (p) => {
      const el = document.querySelector('[data-testid="wasm32-lifecycle-state"]');
      return Boolean(el && el.textContent && el.textContent.includes(p));
    },
    prefix,
    { timeout: timeoutMs }
  );
}

async function runCmd(frame, cmd, marker, timeoutMs = 20000) {
  await frame.locator('.xterm-screen').click();
  await frame.page().keyboard.type(cmd, { delay: 5 });
  await frame.page().keyboard.press('Enter');
  if (marker) {
    await frame.waitForFunction(
      (m) => (document.body?.innerText || '').includes(m),
      marker,
      { timeout: timeoutMs }
    );
  } else {
    await frame.page().waitForTimeout(250);
  }
}

async function benchmarkFiveConfigs() {
  const userDataDir = 'D:/weblinux-disks/pw-phase34-5-bench';
  fs.rmSync(userDataDir, { recursive: true, force: true });
  fs.mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'msedge',
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: ['--enable-features=SharedArrayBuffer'],
  });
  const page = context.pages()[0] || (await context.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  const results = [];
  for (const c of CONFIGS) {
    await page.goto(APP_URL, { waitUntil: 'networkidle' });
    await page.evaluate((cfg) => {
      window.__WEBLINUX_CACHE_CONFIG__ = cfg;
    }, c.cfg);
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });
    await page.locator('text=Debian Linux (wasm32)').first().click();

    const trials = [];
    for (let i = 0; i < 5; i++) {
      if (i === 0) {
        const t0 = Date.now();
        await waitForState(page, 'shell-ready', 45000);
        trials.push(Date.now() - t0);
      } else {
        await page.locator('button:has-text("Stop Linux")').click();
        await waitForState(page, 'stopped', 15000);
        const t0 = Date.now();
        await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
        await waitForState(page, 'shell-ready', 45000);
        trials.push(Date.now() - t0);
      }
    }
    const cacheText = await page.locator('[data-testid="wasm32-cache-panel"]').innerText();
    results.push({ id: c.id, label: c.label, ...summarize(trials), cachePanel: cacheText });
    await page.locator('button:has-text("Back")').click();
  }

  await context.close();
  return { results, errors };
}

async function qualifyBrowser(browserChannel) {
  const userDataDir = `D:/weblinux-disks/pw-phase34-5-${browserChannel}`;
  fs.rmSync(userDataDir, { recursive: true, force: true });
  fs.mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: browserChannel,
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: ['--enable-features=SharedArrayBuffer'],
  });
  const page = context.pages()[0] || (await context.newPage());
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-p345.png') });
  }

  const distroResults = [];
  for (const d of DISTROS) {
    await page.waitForSelector(`text=${d.card}`, { timeout: 10000 });
    const t0 = Date.now();
    await page.locator(`text=${d.card}`).first().click();
    await waitForState(page, 'kernel-running', 45000);
    const kernelRunningMs = Date.now() - t0;
    await waitForState(page, 'shell-ready', 45000);
    const shellReadyMs = Date.now() - t0;

    const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
    const frame = await iframeEl.contentFrame();
    await runCmd(frame, 'cat /etc/os-release', d.osMarker);
    await runCmd(frame, `mkdir -p /home/weblinux/p345 && echo "CACHE_OK_${d.id}" > /home/weblinux/p345/tag.txt && sync && cat /home/weblinux/p345/tag.txt`, `CACHE_OK_${d.id}`);
    await page.waitForTimeout(1200);

    const cachePanel = await page.locator('[data-testid="wasm32-cache-panel"]').innerText();
    if (browserChannel === 'msedge' && d.shot) {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, d.shot) });
    }

    await page.locator('button:has-text("Back")').click();
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 10000 });
    distroResults.push({ id: d.id, kernelRunningMs, shellReadyMs, cachePanel });
  }

  // Test Clear Disposable Cache preserves guest OPFS user data + 10-cycle stability on msedge
  let disposableClearPreservedUserData = false;
  const stabilityCyclesMs = [];
  if (browserChannel === 'msedge') {
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 45000);
    await page.locator('[data-testid="clear-disposable-cache-btn"]').click();
    await page.locator('[data-testid="confirm-clear-disposable-cache-btn"]').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-cache-cleared-safe.png') });

    for (let i = 0; i < 10; i++) {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      const tc0 = Date.now();
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 45000);
      stabilityCyclesMs.push(Date.now() - tc0);
    }

    const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
    const frame = await iframeEl.contentFrame();
    await runCmd(frame, 'cat /home/weblinux/p345/tag.txt', 'CACHE_OK_debian-wasm32');
    disposableClearPreservedUserData = true;
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-10cycle-stability-complete.png') });
  }

  await context.close();
  return { browser: browserChannel, distroResults, disposableClearPreservedUserData, stabilityCyclesMs, errors };
}

const bench = await benchmarkFiveConfigs();
const edge = await qualifyBrowser('msedge');
const chrome = await qualifyBrowser('chrome');

const out = { timestamp: new Date().toISOString(), bench, edge, chrome };
fs.writeFileSync(path.join(RESULTS_DIR, 'cache-benchmarks.json'), JSON.stringify(bench, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix.json'), JSON.stringify({ edge, chrome }, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'stability-results.json'), JSON.stringify({ cycles: edge.stabilityCyclesMs, errors: edge.errors, disposableClearPreservedUserData: edge.disposableClearPreservedUserData }, null, 2));
console.log(JSON.stringify(out, null, 2));
