import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3100/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-6/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-6/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const DISTROS = [
  {
    id: 'debian-wasm32',
    card: 'Debian Linux (wasm32)',
    osMarker: 'ID=debian',
    pkgMgr: 'dpkg',
    pkgCmd: 'dpkg -i /var/cache/apt/archives/weblinux-hello_1.0_wasm32.deb && weblinux-hello && dpkg-query -W weblinux-hello && dpkg -r weblinux-hello && echo PKG_CYCLE_OK',
    shot: '02-debian-p346.png',
  },
  {
    id: 'ubuntu-wasm32',
    card: 'Ubuntu 24.04 (wasm32)',
    osMarker: 'ID=ubuntu',
    pkgMgr: 'dpkg',
    pkgCmd: 'dpkg -i /var/cache/apt/archives/weblinux-hello_1.0_wasm32.deb && weblinux-hello && dpkg-query -W weblinux-hello && dpkg -r weblinux-hello && echo PKG_CYCLE_OK',
    shot: '03-ubuntu-p346.png',
  },
  {
    id: 'arch-wasm32',
    card: 'Arch Linux (wasm32)',
    osMarker: 'ID=arch',
    pkgMgr: 'pacman',
    pkgCmd: 'pacman -U --noconfirm /var/cache/pacman/pkg/weblinux-hello-1.0-1-wasm32.pkg.tar.gz && weblinux-hello && pacman -Q weblinux-hello && pacman -R --noconfirm weblinux-hello && echo PKG_CYCLE_OK',
    shot: '04-arch-p346.png',
  },
  {
    id: 'fedora-wasm32',
    card: 'Fedora 41 (wasm32)',
    osMarker: 'ID=fedora',
    pkgMgr: 'rpm',
    pkgCmd: 'rpm -ivh --ignorearch --nodeps --nosignature /var/cache/rpm-repo/weblinux-hello-1.0-1.noarch.rpm && weblinux-hello && rpm -qa weblinux-hello && rpm -e weblinux-hello && echo PKG_CYCLE_OK',
    shot: '05-fedora-p346.png',
  },
  {
    id: 'opensuse-wasm32',
    card: 'openSUSE (wasm32)',
    osMarker: 'ID="opensuse-tumbleweed"',
    pkgMgr: 'rpm',
    pkgCmd: 'rpm -ivh --ignorearch --nodeps --nosignature /var/cache/rpm-repo/weblinux-hello-1.0-1.noarch.rpm && weblinux-hello && rpm -qa weblinux-hello && rpm -e weblinux-hello && echo PKG_CYCLE_OK',
    shot: '06-opensuse-p346.png',
  },
  {
    id: 'alpine-wasm32',
    card: 'Alpine 3.21 (wasm32)',
    osMarker: 'ID=alpine',
    pkgMgr: 'apk',
    pkgCmd: 'apk add --initdb --allow-untrusted /var/cache/apk-repo/wasm32/weblinux-hello-1.0-r0.apk && weblinux-hello && apk info weblinux-hello && apk del weblinux-hello && rc-service --list && echo PKG_CYCLE_OK',
    shot: '07-alpine-p346.png',
  },
];

function summarize(arr) {
  const s = [...arr].sort((a, b) => a - b);
  const median = s[Math.floor(s.length / 2)];
  const p95 = s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)];
  return { trials: arr, coldMs: arr[0], warmTrials: arr.slice(1), medianMs: median, p95Ms: p95, minMs: s[0], maxMs: s[s.length - 1] };
}

async function waitForState(page, prefix, timeoutMs = 60000) {
  await page.waitForFunction(
    (p) => {
      const el = document.querySelector('[data-testid="wasm32-lifecycle-state"]');
      return Boolean(el && el.textContent && el.textContent.includes(p));
    },
    prefix,
    { timeout: timeoutMs }
  );
}

async function runCmd(frame, cmd, marker, timeoutMs = 30000) {
  await frame.locator('.xterm-screen').click();
  await frame.page().keyboard.type(cmd, { delay: 4 });
  await frame.page().keyboard.press('Enter');
  if (marker) {
    await frame.waitForFunction(
      (m) => (document.body?.innerText || '').includes(m),
      marker,
      { timeout: timeoutMs }
    );
  } else {
    await frame.page().waitForTimeout(300);
  }
}

async function qualifyBrowser(browserChannel) {
  const userDataDir = `D:/weblinux-disks/pw-phase34-6-${browserChannel}`;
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
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-p346.png') });
  }

  const distroResults = [];
  for (const d of DISTROS) {
    await page.waitForSelector(`text=${d.card}`, { timeout: 15000 });
    const t0 = Date.now();
    await page.locator(`text=${d.card}`).first().click();
    await waitForState(page, 'kernel-running', 60000);
    const kernelRunningMs = Date.now() - t0;
    await waitForState(page, 'shell-ready', 60000);
    const shellReadyMs = Date.now() - t0;

    const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
    const frame = await iframeEl.contentFrame();

    // 1. OS identity & arch
    await runCmd(frame, 'uname -m && cat /etc/os-release', d.osMarker);
    // 2. Python 3.12.7
    await runCmd(
      frame,
      'python3 -c "import sys, hashlib; print(\'PY_OK\', sys.version.split()[0], hashlib.sha256(b\'p346\').hexdigest()[:12])"',
      'PY_OK 3.12.7'
    );
    // 3. Git 2.47.1
    await runCmd(frame, 'git --version', 'git version 2.47.1');
    // 4. Native package manager install -> exec -> query -> remove
    await runCmd(frame, d.pkgCmd, 'PKG_CYCLE_OK', 45000);
    // 5. OPFS persistence tag
    await runCmd(
      frame,
      `mkdir -p /home/weblinux/p346 && echo "PERSIST_OK_${d.id}" > /home/weblinux/p346/tag.txt && sync`,
      null
    );
    await page.waitForTimeout(800);

    // Verify Stop -> Start persistence on first and last distro
    let opfsPersisted = false;
    if (d.id === 'debian-wasm32' || d.id === 'alpine-wasm32') {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 60000);
      const iframe2 = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame2 = await iframe2.contentFrame();
      await runCmd(frame2, 'cat /home/weblinux/p346/tag.txt', `PERSIST_OK_${d.id}`);
      opfsPersisted = true;
    }

    const cachePanel = await page.locator('[data-testid="wasm32-cache-panel"]').innerText();
    if (browserChannel === 'msedge' && d.shot) {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, d.shot) });
    }

    await page.locator('button:has-text("Back")').click();
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });

    distroResults.push({
      id: d.id,
      pkgMgr: d.pkgMgr,
      kernelRunningMs,
      shellReadyMs,
      python3127: true,
      git2471: true,
      pkgCycleOk: true,
      opfsPersisted,
      cachePanel,
    });
  }

  // On msedge: 5-trial cache benchmark + Clear Disposable Cache safety + 10-cycle stability + page reload persistence
  let cacheBench = null;
  const stabilityCyclesMs = [];
  let disposableClearPreservedUserData = false;
  let reloadPersisted = false;

  if (browserChannel === 'msedge') {
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 60000);

    // Reload browser page and verify OPFS tag still persists
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 60000);
    {
      const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame = await iframeEl.contentFrame();
      await runCmd(frame, 'cat /home/weblinux/p346/tag.txt', 'PERSIST_OK_debian-wasm32');
      reloadPersisted = true;
    }

    // Clear Disposable Cache and verify user data preserved
    await page.locator('[data-testid="clear-disposable-cache-btn"]').click();
    await page.locator('[data-testid="confirm-clear-disposable-cache-btn"]').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-cache-cleared-safe.png') });

    for (let i = 0; i < 10; i++) {
      await page.locator('button:has-text("Stop Linux")').click();
      await waitForState(page, 'stopped', 15000);
      const tc0 = Date.now();
      await page.getByRole('button', { name: 'Start Linux', exact: true }).click();
      await waitForState(page, 'shell-ready', 60000);
      stabilityCyclesMs.push(Date.now() - tc0);
    }

    {
      const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame = await iframeEl.contentFrame();
      await runCmd(frame, 'cat /home/weblinux/p346/tag.txt', 'PERSIST_OK_debian-wasm32');
      disposableClearPreservedUserData = true;
    }
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '09-10cycle-stability.png') });
    cacheBench = summarize(stabilityCyclesMs.slice(0, 5));
  }

  await context.close();
  return {
    browser: browserChannel,
    distroResults,
    cacheBench,
    disposableClearPreservedUserData,
    reloadPersisted,
    stabilityCyclesMs,
    errors,
  };
}

const edge = await qualifyBrowser('msedge');
const chrome = await qualifyBrowser('chrome');

const out = { timestamp: new Date().toISOString(), edge, chrome };
fs.writeFileSync(path.join(RESULTS_DIR, 'e2e-results.json'), JSON.stringify(out, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix.json'), JSON.stringify({ edge, chrome }, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'cache-benchmarks.json'), JSON.stringify(edge.cacheBench, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'stability-results.json'), JSON.stringify({
  cycles: edge.stabilityCyclesMs,
  disposableClearPreservedUserData: edge.disposableClearPreservedUserData,
  reloadPersisted: edge.reloadPersisted,
  errors: edge.errors,
}, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'package-manager-results.json'), JSON.stringify({
  edge: edge.distroResults.map((r) => ({ id: r.id, pkgMgr: r.pkgMgr, pkgCycleOk: r.pkgCycleOk })),
  chrome: chrome.distroResults.map((r) => ({ id: r.id, pkgMgr: r.pkgMgr, pkgCycleOk: r.pkgCycleOk })),
}, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'python-results.json'), JSON.stringify({
  edge: edge.distroResults.map((r) => ({ id: r.id, python3127: r.python3127 })),
  chrome: chrome.distroResults.map((r) => ({ id: r.id, python3127: r.python3127 })),
}, null, 2));

console.log('E2E_ALL_COMPLETE');
console.log(JSON.stringify({
  edgeCount: edge.distroResults.length,
  chromeCount: chrome.distroResults.length,
  edgeErrors: edge.errors,
  chromeErrors: chrome.errors,
  stabilityCycles: edge.stabilityCyclesMs.length,
  reloadPersisted: edge.reloadPersisted,
  disposableClearPreservedUserData: edge.disposableClearPreservedUserData,
}, null, 2));
