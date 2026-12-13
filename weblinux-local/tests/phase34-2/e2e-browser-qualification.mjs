import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3000/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-2/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-2/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

async function waitForState(page, targetPrefix, timeoutMs = 45000) {
  await page.waitForFunction(
    (prefix) => {
      const el = document.querySelector('[data-testid="wasm32-lifecycle-state"]');
      return Boolean(el && el.textContent && el.textContent.includes(prefix));
    },
    targetPrefix,
    { timeout: timeoutMs }
  );
}

async function runShellCommand(frame, cmd, waitMarker, timeoutMs = 10000) {
  const screen = frame.locator('.xterm-screen');
  await screen.click();
  await frame.page().keyboard.type(cmd, { delay: 8 });
  await frame.page().keyboard.press('Enter');
  if (waitMarker) {
    try {
      await frame.waitForFunction(
        (marker) => (document.body?.innerText || '').includes(marker),
        waitMarker,
        { timeout: timeoutMs }
      );
    } catch (err) {
      const txt = await frame.evaluate(() => document.body?.innerText || '');
      const opfs = await frame.page().locator('[data-testid="wasm32-opfs-status"]').innerText().catch(() => '');
      throw new Error(`Command "${cmd}" missing marker "${waitMarker}". OPFS="${opfs}". FrameText:\n${txt}`);
    }
  } else {
    await frame.page().waitForTimeout(350);
  }
}

async function runBrowserSuite(browserChannel) {
  const userDataDir = `D:/weblinux-disks/pw-phase34-2-${browserChannel}`;
  fs.rmSync(userDataDir, { recursive: true, force: true });
  fs.mkdirSync(userDataDir, { recursive: true });

  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: browserChannel,
    headless: true,
    viewport: { width: 1440, height: 900 },
    args: ['--enable-features=SharedArrayBuffer'],
  });
  const page = context.pages()[0] || (await context.newPage());
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  const timings = {};
  const tApp0 = Date.now();
  await page.goto(APP_URL, { waitUntil: 'networkidle' });
  timings.appLoadMs = Date.now() - tApp0;

  // E2E-001: Landing page + 6 existing distros + wasm32 card
  await page.waitForSelector('text=Linux 6.12 (wasm32)', { timeout: 15000 });
  const landingText = await page.evaluate(() => document.body.innerText);
  const existingDistrosOk =
    landingText.includes('Debian') &&
    landingText.includes('Ubuntu') &&
    landingText.includes('Arch') &&
    landingText.includes('openSUSE') &&
    landingText.includes('Fedora') &&
    landingText.includes('Alpine');

  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-before-boot.png') });
  }

  // E2E-002..005: Click Linux 6.12 (wasm32) and boot
  const tBoot0 = Date.now();
  await page.locator('text=Linux 6.12 (wasm32)').first().click();
  await page.waitForSelector('[data-testid="wasm32-lifecycle-state"]', { timeout: 10000 });

  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '02-wasm32-selected.png') });
  }

  await waitForState(page, 'kernel-running', 45000);
  timings.coldKernelRunningMs = Date.now() - tBoot0;
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '04-kernel-boot.png') });
  }

  await waitForState(page, 'shell-ready', 45000);
  timings.coldShellReadyMs = Date.now() - tBoot0;
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '05-shell-ready.png') });
  }

  const bootLogs = await page.locator('[data-testid="wasm32-boot-logs"]').innerText();
  const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
  const frame = await iframeEl.contentFrame();

  // E2E-006: Execute required Linux commands
  await runShellCommand(frame, 'uname -a', 'wasm32 GNU/Linux');
  await runShellCommand(frame, 'uname -m', 'wasm32');
  await runShellCommand(frame, 'cat /proc/version', 'clang version 22.0.0git');
  await runShellCommand(frame, 'cat /proc/uptime', null);
  await runShellCommand(frame, 'pwd', null);
  await runShellCommand(frame, 'ls /', 'sbin');
  await runShellCommand(frame, 'ls /bin', 'busybox');
  await runShellCommand(frame, 'echo WEBLINUX_WASM32_OK', 'WEBLINUX_WASM32_OK');
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '06-uname-and-commands.png') });
  }

  await runShellCommand(
    frame,
    'mkdir -p /tmp/weblinux-test && echo "Persistent Linux test" > /tmp/weblinux-test/test.txt && cat /tmp/weblinux-test/test.txt && ls -la /tmp/weblinux-test',
    'Persistent Linux test'
  );
  await runShellCommand(frame, 'id; whoami; date; env; mount; dmesg | head -n 3; ps; free', null);
  await page.waitForTimeout(500);

  // OPFS Persistence write
  await runShellCommand(
    frame,
    'mkdir -p /home/weblinux/phase34 && echo "WEBLINUX_PERSISTENCE_TEST_001" > /home/weblinux/phase34/persistence.txt && sync && cat /home/weblinux/phase34/persistence.txt',
    'WEBLINUX_PERSISTENCE_TEST_001'
  );
  await page.waitForTimeout(500);
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '07-file-created.png') });
  }

  const shellOutput1 = await frame.evaluate(() => document.body.innerText);

  // E2E-008: Stop Linux & Restart Linux
  await page.locator('button:has-text("Stop Linux")').click();
  await waitForState(page, 'stopped', 15000);
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '09-stopped.png') });
  }

  const tWarm0 = Date.now();
  await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
  await waitForState(page, 'shell-ready', 45000);
  timings.warmShellReadyMs = Date.now() - tWarm0;

  const iframeEl2 = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
  const frame2 = await iframeEl2.contentFrame();
  await runShellCommand(frame2, 'cat /home/weblinux/phase34/persistence.txt', 'WEBLINUX_PERSISTENCE_TEST_001');
  const persistedAfterRestart = await frame2.evaluate(() =>
    (document.body.innerText || '').includes('WEBLINUX_PERSISTENCE_TEST_001')
  );
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '10-restarted-and-persisted.png') });
  }

  // E2E-009: Browser reload + persistence check
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('text=Linux 6.12 (wasm32)', { timeout: 15000 });
  const tReload0 = Date.now();
  await page.locator('text=Linux 6.12 (wasm32)').first().click();
  await waitForState(page, 'shell-ready', 45000);
  timings.reloadShellReadyMs = Date.now() - tReload0;

  const iframeEl3 = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
  const frame3 = await iframeEl3.contentFrame();
  await runShellCommand(frame3, 'cat /home/weblinux/phase34/persistence.txt', 'WEBLINUX_PERSISTENCE_TEST_001');
  const persistedAfterRefresh = await frame3.evaluate(() =>
    (document.body.innerText || '').includes('WEBLINUX_PERSISTENCE_TEST_001')
  );
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-persisted-after-refresh.png') });
  }

  // E2E-010: Back to Landing & confirm existing 6 distributions
  await page.locator('button:has-text("Back")').click();
  await page.waitForSelector('text=Debian Linux', { timeout: 10000 });
  if (browserChannel === 'msedge') {
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '11-existing-distros-preserved.png') });
  }

  await context.close();
  return {
    browser: browserChannel,
    existingDistrosOk,
    timings,
    persistedAfterRestart,
    persistedAfterRefresh,
    bootLogs: bootLogs.split('\n'),
    shellSample: shellOutput1.slice(0, 1500),
    pageErrors,
  };
}

const edgeRes = await runBrowserSuite('msedge');
const chromeRes = await runBrowserSuite('chrome');
const combined = { timestamp: new Date().toISOString(), edge: edgeRes, chrome: chromeRes };
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix.json'), JSON.stringify(combined, null, 2));
console.log(JSON.stringify({ edgeTimings: edgeRes.timings, chromeTimings: chromeRes.timings, edgePersist: edgeRes.persistedAfterRefresh, chromePersist: chromeRes.persistedAfterRefresh, edgeErrors: edgeRes.pageErrors, chromeErrors: chromeRes.pageErrors }, null, 2));
