import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3000/';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-2/results';

function stats(arr) {
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return {
    min: sorted[0],
    median: sorted.length % 2 === 1 ? sorted[mid] : Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(1)),
    max: sorted[sorted.length - 1],
    samples: arr,
  };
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

const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--enable-features=SharedArrayBuffer'],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto(APP_URL, { waitUntil: 'networkidle' });
await page.waitForSelector('text=Linux 6.12 (wasm32)', { timeout: 15000 });
await page.locator('text=Linux 6.12 (wasm32)').first().click();

const kernelRunningMs = [];
const shellReadyMs = [];
const stopMs = [];

// 10 consecutive boot/shutdown cycles (first 5 also recorded as warm/cached trials)
for (let i = 0; i < 10; i++) {
  if (i > 0) {
    await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
  }
  const t0 = Date.now();
  await waitForState(page, 'kernel-running', 45000);
  kernelRunningMs.push(Date.now() - t0);
  await waitForState(page, 'shell-ready', 45000);
  shellReadyMs.push(Date.now() - t0);

  const tStop0 = Date.now();
  await page.locator('button:has-text("Stop Linux")').click();
  await waitForState(page, 'stopped', 15000);
  stopMs.push(Date.now() - tStop0);
}

const iframeCountAfterStop = await page.locator('[data-testid="wasm32-host-iframe"]').count();
await browser.close();

const metrics = {
  timestamp: new Date().toISOString(),
  browser: 'msedge',
  cycles: 10,
  iframeCountAfterStop,
  errors,
  coldTrial1: { kernelRunningMs: kernelRunningMs[0], shellReadyMs: shellReadyMs[0], stopMs: stopMs[0] },
  warmFiveTrials: {
    kernelRunningMs: stats(kernelRunningMs.slice(1, 6)),
    shellReadyMs: stats(shellReadyMs.slice(1, 6)),
    stopMs: stats(stopMs.slice(1, 6)),
  },
  allTenCycles: {
    kernelRunningMs: stats(kernelRunningMs),
    shellReadyMs: stats(shellReadyMs),
    stopMs: stats(stopMs),
  },
};

fs.writeFileSync(path.join(RESULTS_DIR, 'boot-metrics.json'), JSON.stringify(metrics, null, 2));
console.log(JSON.stringify(metrics, null, 2));
