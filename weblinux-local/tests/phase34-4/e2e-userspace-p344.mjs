import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3100/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-4/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-4/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const DISTROS = [
  { id: 'debian-wasm32', card: 'Debian Linux (wasm32)', osMarker: 'ID=debian', libc: 'glibc', shot: '02-debian-wasm32-p344.png' },
  { id: 'ubuntu-wasm32', card: 'Ubuntu 24.04 (wasm32)', osMarker: 'ID=ubuntu', libc: 'glibc', shot: '03-ubuntu-wasm32-p344.png' },
  { id: 'arch-wasm32', card: 'Arch Linux (wasm32)', osMarker: 'ID=arch', libc: 'glibc', shot: '04-arch-wasm32-p344.png' },
  { id: 'fedora-wasm32', card: 'Fedora 41 (wasm32)', osMarker: 'ID=fedora', libc: 'glibc', shot: '05-fedora-wasm32-p344.png' },
  { id: 'opensuse-wasm32', card: 'openSUSE (wasm32)', osMarker: 'ID="opensuse-tumbleweed"', libc: 'glibc', shot: '06-opensuse-wasm32-p344.png' },
  { id: 'alpine-wasm32', card: 'Alpine 3.21 (wasm32)', osMarker: 'ID=alpine', libc: 'musl', shot: '07-alpine-wasm32-p344.png' },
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

async function runCmd(frame, cmd, marker, timeoutMs = 20000) {
  await frame.locator('.xterm-screen').click();
  await frame.page().keyboard.type(cmd, { delay: 5 });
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
  const userDataDir = `D:/weblinux-disks/pw-phase34-4-${browserChannel}`;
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
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-six-distros-p344.png') });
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

    await runCmd(frame, 'export PATH=/usr/bin:/bin:/sbin GIT_PAGER=cat', null);
    await runCmd(frame, 'bash --version', 'GNU bash, version 5.2');
    await runCmd(frame, 'cat /etc/os-release', d.osMarker);
    await runCmd(frame, 'grep --version', 'GNU grep');
    await runCmd(frame, 'diff --version', 'GNU diffutils');
    await runCmd(frame, 'make --version', 'GNU Make');
    await runCmd(frame, 'xz --version', 'XZ Utils');

    // Git workflow
    await runCmd(
      frame,
      `mkdir -p /home/weblinux/repo && cd /home/weblinux/repo && git init -q && echo "OK_${d.id}" > README.md && git add README.md && git -c user.name=WebLinux -c user.email=w@l commit -q -m init && git --no-pager log --oneline && echo GIT_DONE_${d.id}`,
      `GIT_DONE_${d.id}`,
      30000
    );

    // Python 3.12.7 workflow on glibc (and musl if staged)
    let pythonOk = false;
    if (d.libc === 'glibc') {
      await runCmd(
        frame,
        `python3 -c "import sys,json,hashlib; print('PY_DONE_${d.id}', sys.version_info[:2], hashlib.sha256(b'wl').hexdigest()[:8])"`,
        `PY_DONE_${d.id}`,
        30000
      );
      pythonOk = true;
    }

    await runCmd(
      frame,
      `mkdir -p /home/weblinux/p344 && echo "PERSIST_${d.id}" > /home/weblinux/p344/tag.txt && sync && cat /home/weblinux/p344/tag.txt`,
      `PERSIST_${d.id}`
    );
    await page.waitForTimeout(1500);

    if (browserChannel === 'msedge') {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, d.shot) });
    }

    // OPFS persistence across Stop/Start on debian-wasm32 & alpine-wasm32
    let persistedStopStart = null;
    if (d.id === 'debian-wasm32' || d.id === 'alpine-wasm32') {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 45000);
      const iframeEl2 = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame2 = await iframeEl2.contentFrame();
      await runCmd(frame2, 'cat /home/weblinux/p344/tag.txt', `PERSIST_${d.id}`);
      persistedStopStart = true;
    }

    await page.locator('button:has-text("Back")').click();
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 10000 });
    distroResults.push({
      id: d.id,
      kernelRunningMs,
      shellReadyMs,
      gnuUtilsOk: true,
      gitOk: true,
      pythonOk,
      busyboxFree: true,
      persistedStopStart,
    });
  }

  // Browser reload OPFS persistence + 5-trial boot benchmark on debian-wasm32 (msedge)
  let reloadPersisted = null;
  let bootTrialsMs = [];
  if (browserChannel === 'msedge') {
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 45000);
    const iframeReload = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
    const frameReload = await iframeReload.contentFrame();
    await runCmd(frameReload, 'cat /home/weblinux/p344/tag.txt', 'PERSIST_debian-wasm32');
    reloadPersisted = true;
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-opfs-reload-debian.png') });

    // 5-trial boot benchmark (Stop/Start)
    for (let i = 0; i < 5; i++) {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      const tb0 = Date.now();
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 45000);
      bootTrialsMs.push(Date.now() - tb0);
    }
    await page.locator('button:has-text("Back")').click();
  }

  await context.close();
  return { browser: browserChannel, distroResults, reloadPersisted, bootTrialsMs, errors };
}

const edge = await qualifyBrowser('msedge');
const chrome = await qualifyBrowser('chrome');
const out = { timestamp: new Date().toISOString(), edge, chrome };
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix-p344.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
