#!/usr/bin/env node
/**
 * WebLinux Phase 32 — Reproducible Execution & Performance Benchmark Suite
 * Measures cold/warm startup, ExecutionProfiler telemetry, guest CPU/syscall/app workloads,
 * and KDE app launch latencies across multiple trials.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');
const desktopReadiness = require('E:/Web-Linux/weblinux-local/tests/helpers/desktop-readiness.js');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = process.env.WEBLINUX_URL || 'http://localhost:3000/';

function parseArgs(argv) {
  const args = {
    label: 'baseline',
    distro: 'debian-firefox',
    trials: 5,
    cold: false,
    skipDesktop: false,
    out: 'D:\\weblinux-disks\\phase32-native-execution\\baseline.json',
  };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--label' && argv[i + 1]) args.label = argv[++i];
    else if (argv[i] === '--distro' && argv[i + 1]) args.distro = argv[++i];
    else if (argv[i] === '--trials' && argv[i + 1]) args.trials = Number(argv[++i]);
    else if (argv[i] === '--cold') args.cold = true;
    else if (argv[i] === '--skip-desktop') args.skipDesktop = true;
    else if (argv[i] === '--out' && argv[i + 1]) args.out = argv[++i];
  }
  return args;
}

function calcStats(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return { n: 0, min: null, p50: null, p90: null, p95: null, max: null, mean: null, stddev: null };
  const pct = (p) => nums[Math.min(nums.length - 1, Math.floor(nums.length * p))];
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const variance = nums.reduce((a, b) => a + (b - mean) ** 2, 0) / nums.length;
  return {
    n: nums.length,
    min: Number(nums[0].toFixed(2)),
    p50: Number(pct(0.5).toFixed(2)),
    p90: Number(pct(0.9).toFixed(2)),
    p95: Number(pct(0.95).toFixed(2)),
    max: Number(nums[nums.length - 1].toFixed(2)),
    mean: Number(mean.toFixed(2)),
    stddev: Number(Math.sqrt(variance).toFixed(2)),
  };
}

async function runGuestCmd(page, cmd, timeoutMs = 20000) {
  return page.evaluate(
    async ({ c, t }) => {
      try {
        const res = await window.weblinuxAdapter.runCommand(c, t);
        return typeof res === 'string' ? res : (res?.out ?? res?.stdout ?? '');
      } catch {
        return '';
      }
    },
    { c: cmd, t: timeoutMs }
  );
}

async function measureWorkloadMs(page, chrootCmd, shellSnippet, trials = 5) {
  // Warmup trial
  await runGuestCmd(page, `${chrootCmd} /bin/sh -c '${shellSnippet}'`, 25000);
  const samples = [];
  for (let i = 0; i < trials; i++) {
    const t0 = Date.now();
    await runGuestCmd(page, `${chrootCmd} /bin/sh -c '${shellSnippet}'`, 25000);
    samples.push(Date.now() - t0);
  }
  return { samples, stats: calcStats(samples) };
}

async function main() {
  const args = parseArgs(process.argv);
  const profileDir = path.join('D:\\weblinux-disks\\phase32-native-execution', `.edge-profile-${args.label}`);
  if (args.cold) {
    fs.rmSync(profileDir, { recursive: true, force: true });
  }
  fs.mkdirSync(profileDir, { recursive: true });
  fs.mkdirSync(path.dirname(args.out), { recursive: true });

  const browser = await chromium.launchPersistentContext(profileDir, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1620,980'],
  });

  const report = {
    schemaVersion: 1,
    label: args.label,
    distro: args.distro,
    coldCache: args.cold,
    trials: args.trials,
    timestamp: new Date().toISOString(),
    startup: {},
    profiler: null,
    workloads: {},
    desktopAppsMs: {},
    status: 'unknown',
  };

  try {
    const page = browser.pages()[0] || (await browser.newPage());
    page.on('framenavigated', (frame) => {
      if (frame === page.mainFrame()) console.log('[navigated]', frame.url());
    });
    page.on('crash', () => console.log('[page crashed]'));
    const tNav = Date.now();
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector('button:has-text("Debian Linux")', { timeout: 30000 });
    report.startup.pageLoadMs = Date.now() - tNav;

    const tLaunch = Date.now();
    await page.click('button:has-text("Debian Linux")');
    const ready = await desktopReadiness.waitForDesktopReady(page, {
      chrootCmd: 'debian',
      timeoutMs: args.cold ? 260000 : 180000,
      settleAfterReadyMs: 1000,
    });
    report.startup.desktopUsableMs = Date.now() - tLaunch;
    report.startup.firstRenderedFrameMs = ready?.milestones?.firstRenderedFrame?.elapsedMs ?? null;
    report.profiler = await page.evaluate(() => window.weblinuxProfiler?.snapshot?.() || null);

    // CPU & Application & Syscall Workloads (each warmed 1x + N measured trials)
    const chroot = 'debian';
    report.workloads.intLoop = await measureWorkloadMs(page, chroot, 'i=0; s=0; while [ $i -lt 3000 ]; do s=$((s + i)); i=$((i + 1)); done', args.trials);
    report.workloads.sha256Hash = await measureWorkloadMs(page, chroot, 'dd if=/dev/zero bs=65536 count=8 2>/dev/null | sha256sum >/dev/null', args.trials);
    report.workloads.gzipCompress = await measureWorkloadMs(page, chroot, 'dd if=/dev/zero bs=65536 count=8 2>/dev/null | gzip -c | gzip -d >/dev/null', args.trials);
    report.workloads.fileStatWalk = await measureWorkloadMs(page, chroot, 'find /usr/bin -maxdepth 1 >/dev/null', args.trials);
    report.workloads.fileCopyRm = await measureWorkloadMs(page, chroot, 'mkdir -p /tmp/p32b && seq 1 50 >/tmp/p32b/a && cp /tmp/p32b/a /tmp/p32b/b && rm -rf /tmp/p32b', args.trials);
    report.workloads.textGrepAwk = await measureWorkloadMs(page, chroot, 'awk "BEGIN{for(i=0;i<2000;i++) print i}" | grep -c "99"', args.trials);
    report.workloads.pipeIpc = await measureWorkloadMs(page, chroot, 'seq 1 2000 | sort -nr | head -n 5 >/dev/null', args.trials);

    if (!args.skipDesktop) {
      // Measure Konsole launch twice (cold vs warm)
      for (const phase of ['cold', 'warm']) {
        const before = await page.evaluate(() => (window.rvDisplay?.windowList?.() || []).length);
        const t0 = Date.now();
        await runGuestCmd(page, `${chroot} /bin/sh -c 'X=/tmp/runtime-root; export XDG_RUNTIME_DIR=$X WAYLAND_DISPLAY=wayland-0 DBUS_SESSION_BUS_ADDRESS=unix:path=$X/bus QT_QPA_PLATFORM=wayland GALLIUM_DRIVER=virpipe VTEST_SOCKET_NAME=$X/rvgpu-0; nohup konsole >/dev/null 2>&1 &'`, 5000);
        const dl = Date.now() + 20000;
        let launched = null;
        while (Date.now() < dl) {
          const cur = await page.evaluate(() => (window.rvDisplay?.windowList?.() || []).length);
          if (cur > before) { launched = Date.now() - t0; break; }
          await page.waitForTimeout(100);
        }
        report.desktopAppsMs[`konsole_${phase}`] = launched;
        await runGuestCmd(page, `${chroot} /bin/sh -c 'pkill -TERM -x konsole 2>/dev/null || true'`, 4000);
        await page.waitForTimeout(600);
      }
    }

    report.profiler = await page.evaluate(() => window.weblinuxProfiler?.snapshot?.() || null);
    const tShut = Date.now();
    await page.evaluate(async () => {
      if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
    });
    report.startup.shutdownMs = Date.now() - tShut;
    report.status = 'ok';
  } catch (err) {
    report.status = 'error';
    report.error = err?.stack || err?.message || String(err);
    try {
      const page = browser.pages()[0];
      if (page) {
        report.profiler = await page.evaluate(() => window.weblinuxProfiler?.snapshot?.() || null);
        report.logsTail = await page.evaluate(() => window.weblinuxAdapter?.getLogs?.()?.slice(-25) || []);
      }
    } catch {}
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }

  fs.writeFileSync(args.out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.status === 'ok' ? 0 : 1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
