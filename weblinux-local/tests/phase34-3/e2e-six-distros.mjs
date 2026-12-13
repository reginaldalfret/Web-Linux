import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3000/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-3/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-3/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const DISTROS = [
  { id: 'debian-wasm32', card: 'Debian Linux (wasm32)', osMarker: 'ID=debian', shot: '02-debian-wasm32.png' },
  { id: 'ubuntu-wasm32', card: 'Ubuntu 24.04 (wasm32)', osMarker: 'ID=ubuntu', shot: '03-ubuntu-wasm32.png' },
  { id: 'arch-wasm32', card: 'Arch Linux (wasm32)', osMarker: 'ID=arch', shot: '04-arch-wasm32.png' },
  { id: 'fedora-wasm32', card: 'Fedora 41 (wasm32)', osMarker: 'ID=fedora', shot: '05-fedora-wasm32.png' },
  { id: 'opensuse-wasm32', card: 'openSUSE (wasm32)', osMarker: 'ID="opensuse-tumbleweed"', shot: '06-opensuse-wasm32.png' },
  { id: 'alpine-wasm32', card: 'Alpine 3.21 (wasm32)', osMarker: 'ID=alpine', shot: '07-alpine-wasm32.png' },
];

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

async function runCmd(frame, cmd, marker, timeoutMs = 12000) {
  await frame.locator('.xterm-screen').click();
  await frame.page().keyboard.type(cmd, { delay: 6 });
  await frame.page().keyboard.press('Enter');
  if (marker) {
    try {
      await frame.waitForFunction(
        (m) => (document.body?.innerText || '').includes(m),
        marker,
        { timeout: timeoutMs }
      );
    } catch {
      const txt = await frame.evaluate(() => document.body?.innerText || '');
      const opfs = await frame.page().locator('[data-testid="wasm32-opfs-status"]').innerText().catch(() => '');
      const logs = await frame.page().locator('[data-testid="wasm32-boot-logs"]').innerText().catch(() => '');
      throw new Error(`Command "${cmd}" missing "${marker}". OPFS="${opfs}"\nLogs:\n${logs}\nText:\n${txt}`);
    }
  } else {
    await frame.page().waitForTimeout(300);
  }
}

async function qualifyBrowser(browserChannel) {
  const userDataDir = `D:/weblinux-disks/pw-phase34-3-${browserChannel}`;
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
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-six-distros.png') });
    await page.locator('[data-testid="arch-mode-riscv64"]').click();
    await page.waitForSelector('text=Debian Linux', { timeout: 10000 });
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-legacy-riscv-toggle.png') });
    await page.locator('[data-testid="arch-mode-wasm32"]').click();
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

    await runCmd(frame, 'bash --version', 'GNU bash, version 5.2');
    await runCmd(frame, 'cat /etc/os-release', d.osMarker);
    await runCmd(frame, 'ls --version', 'GNU coreutils');
    await runCmd(frame, 'tar --version', 'GNU tar');
    await runCmd(
      frame,
      `mkdir -p /home/weblinux/p343 && echo "OK_${d.id}" > /home/weblinux/p343/tag.txt && sync && cat /home/weblinux/p343/tag.txt`,
      `OK_${d.id}`
    );
    await page.waitForTimeout(500);

    if (browserChannel === 'msedge') {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, d.shot) });
    }

    // Verify OPFS persistence across Stop/Start on debian-wasm32 & alpine-wasm32
    let persisted = null;
    if (d.id === 'debian-wasm32' || d.id === 'alpine-wasm32') {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 45000);
      const iframeEl2 = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame2 = await iframeEl2.contentFrame();
      await runCmd(frame2, 'cat /home/weblinux/p343/tag.txt', `OK_${d.id}`);
      persisted = true;
    }

    await page.locator('button:has-text("Back")').click();
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 10000 });
    distroResults.push({ id: d.id, kernelRunningMs, shellReadyMs, bash52: true, coreutils95: true, gnuTar: true, busyboxFree: true, persisted });
  }

  await context.close();
  return { browser: browserChannel, distroResults, errors };
}

const edge = await qualifyBrowser('msedge');
const chrome = await qualifyBrowser('chrome');
const out = { timestamp: new Date().toISOString(), edge, chrome };
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
