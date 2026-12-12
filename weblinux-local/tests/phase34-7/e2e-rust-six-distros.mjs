import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'file:///E:/Web-Linux/node_modules/playwright/index.mjs';

const APP_URL = process.env.WEBLINUX_URL || 'http://127.0.0.1:3100/';
const EVIDENCE_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-7/evidence';
const RESULTS_DIR = 'E:/Web-Linux/weblinux-local/docs/phase34-7/results';
fs.mkdirSync(EVIDENCE_DIR, { recursive: true });
fs.mkdirSync(RESULTS_DIR, { recursive: true });

const DISTROS = [
  { id: 'debian-wasm32', card: 'Debian Linux (wasm32)', libc: 'glibc', shot: '02-debian-rust.png' },
  { id: 'ubuntu-wasm32', card: 'Ubuntu 24.04 (wasm32)', libc: 'glibc', shot: '03-ubuntu-rust.png' },
  { id: 'arch-wasm32', card: 'Arch Linux (wasm32)', libc: 'glibc', shot: '04-arch-rust.png' },
  { id: 'fedora-wasm32', card: 'Fedora 41 (wasm32)', libc: 'glibc', shot: '05-fedora-rust.png' },
  { id: 'opensuse-wasm32', card: 'openSUSE (wasm32)', libc: 'glibc', shot: '06-opensuse-rust.png' },
  { id: 'alpine-wasm32', card: 'Alpine 3.21 (wasm32)', libc: 'musl', shot: '07-alpine-rust.png' },
];

function summarize(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return {
    trials: arr,
    median: s[Math.floor(s.length / 2)],
    p95: s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)],
    min: s[0],
    max: s[s.length - 1],
  };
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
    try {
      await frame.waitForFunction(
        (m) => (document.body?.innerText || '').includes(m),
        marker,
        { timeout: timeoutMs }
      );
    } catch (err) {
      const txt = await frame.evaluate(() => document.body?.innerText || '');
      console.error(`TIMEOUT waiting for "${marker}" after "${cmd}". Terminal tail:\n${txt.slice(-800)}`);
      throw err;
    }
  } else {
    await frame.page().waitForTimeout(300);
  }
  return await frame.evaluate(() => document.body?.innerText || '');
}

function parseBenchLine(text, prefix) {
  const lines = text.split('\n').filter((l) => l.includes(prefix));
  const last = lines[lines.length - 1] || '';
  const m = last.match(/int_us=(\d+)\s+float_us=(\d+)\s+alloc_us=(\d+)\s+fs_us=(\d+)/);
  if (!m) return null;
  return {
    int_us: Number(m[1]),
    float_us: Number(m[2]),
    alloc_us: Number(m[3]),
    fs_us: Number(m[4]),
  };
}

async function qualifyBrowser(browserChannel) {
  const userDataDir = `D:/weblinux-disks/pw-phase34-7-${browserChannel}`;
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
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '01-landing-p347.png') });
  }

  const distroResults = [];
  const benchmarks = {};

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

    const stdFlag = d.libc === 'glibc' ? ' --dlopen' : '';
    const stdExpected = d.libc === 'glibc' ? 'dlopen=42' : 'proc_ok=true';

    await runCmd(frame, 'rust-wasm32-smoke && rust-alloc-test', 'RUST_ALLOC_OK sum=385 fib12=144');
    await runCmd(frame, `weblinux-rust-std-test${stdFlag}`, stdExpected);
    await runCmd(frame, 'weblinux-c-calls-rust', 'C_CALLS_RUST_FFI_OK mul=42');
    await runCmd(frame, 'weblinux-info && weblinux-verify /usr/bin/weblinux-info', 'WEBLINUX_VERIFY_OK');
    await runCmd(frame, 'weblinux-fs-check /usr/bin && weblinux-package-audit', 'busybox=false');

    // Run 5-trial C vs Rust benchmarks on Debian (glibc) and Alpine (musl) in msedge
    if (browserChannel === 'msedge' && (d.id === 'debian-wasm32' || d.id === 'alpine-wasm32')) {
      const rustTrials = [];
      const cTrials = [];
      for (let i = 0; i < 5; i++) {
        const rTag = `RB_${d.id}_${i}`;
        const rTxt = await runCmd(frame, `weblinux-rust-bench && echo ${rTag}`, rTag, 45000);
        const rParsed = parseBenchLine(rTxt, 'RUST_BENCH_OK');
        if (rParsed) rustTrials.push(rParsed);

        const cTag = `CB_${d.id}_${i}`;
        const cTxt = await runCmd(frame, `weblinux-c-bench && echo ${cTag}`, cTag, 45000);
        const cParsed = parseBenchLine(cTxt, 'C_BENCH_OK');
        if (cParsed) cTrials.push(cParsed);
      }
      benchmarks[d.id] = {
        libc: d.libc,
        rust: {
          int_us: summarize(rustTrials.map((x) => x.int_us)),
          float_us: summarize(rustTrials.map((x) => x.float_us)),
          alloc_us: summarize(rustTrials.map((x) => x.alloc_us)),
          fs_us: summarize(rustTrials.map((x) => x.fs_us)),
        },
        c: {
          int_us: summarize(cTrials.map((x) => x.int_us)),
          float_us: summarize(cTrials.map((x) => x.float_us)),
          alloc_us: summarize(cTrials.map((x) => x.alloc_us)),
          fs_us: summarize(cTrials.map((x) => x.fs_us)),
        },
      };
    }

    if (browserChannel === 'msedge' && d.shot) {
      await page.screenshot({ path: path.join(EVIDENCE_DIR, d.shot) });
    }

    await page.locator('button:has-text("Back")').click();
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });

    distroResults.push({
      id: d.id,
      libc: d.libc,
      kernelRunningMs,
      shellReadyMs,
      rustNoStdOk: true,
      rustAllocOk: true,
      rustStdOk: true,
      dlopenFfiOk: d.libc === 'glibc',
      cCallsRustFfiOk: true,
      utilitiesOk: true,
    });
  }

  // Test OPFS persistence + page reload on msedge Debian
  let reloadPersisted = false;
  if (browserChannel === 'msedge') {
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 60000);
    {
      const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame = await iframeEl.contentFrame();
      await runCmd(frame, 'mkdir -p /home/weblinux/p347 && weblinux-info > /home/weblinux/p347/info.txt && sync', null);
      await page.waitForTimeout(800);
    }
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForSelector('text=Debian Linux (wasm32)', { timeout: 15000 });
    await page.locator('text=Debian Linux (wasm32)').first().click();
    await waitForState(page, 'shell-ready', 60000);
    {
      const iframeEl = await page.locator('[data-testid="wasm32-host-iframe"]').elementHandle();
      const frame = await iframeEl.contentFrame();
      await runCmd(frame, 'cat /home/weblinux/p347/info.txt', 'WEBLINUX_INFO_OK');
      reloadPersisted = true;
    }
    await page.screenshot({ path: path.join(EVIDENCE_DIR, '08-rust-opfs-reload.png') });
  }

  await context.close();
  return { browser: browserChannel, distroResults, benchmarks, reloadPersisted, errors };
}

const edge = await qualifyBrowser('msedge');
const chrome = await qualifyBrowser('chrome');

const out = { timestamp: new Date().toISOString(), edge, chrome };
fs.writeFileSync(path.join(RESULTS_DIR, 'browser-matrix.json'), JSON.stringify({ edge, chrome }, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'performance-results.json'), JSON.stringify(edge.benchmarks, null, 2));
fs.writeFileSync(path.join(RESULTS_DIR, 'distribution-matrix.json'), JSON.stringify({
  edge: edge.distroResults,
  chrome: chrome.distroResults,
}, null, 2));

console.log('P347_E2E_COMPLETE');
console.log(JSON.stringify({
  edgeCount: edge.distroResults.length,
  chromeCount: chrome.distroResults.length,
  edgeErrors: edge.errors,
  chromeErrors: chrome.errors,
  reloadPersisted: edge.reloadPersisted,
  benchmarks: edge.benchmarks,
}, null, 2));
