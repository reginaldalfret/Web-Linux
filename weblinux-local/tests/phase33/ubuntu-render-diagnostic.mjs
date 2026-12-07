#!/usr/bin/env node
/**
 * Phase 33 — Live Diagnostic for openSUSE Readiness & Ubuntu Frame Pacing
 * Collects host display/GPU stats, guest process tree, plasmashell/rvgpu logs,
 * and 4s frame-pacing telemetry without modifying readiness thresholds.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');
const desktopReadiness = require('E:/Web-Linux/weblinux-local/tests/helpers/desktop-readiness.js');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = process.env.WEBLINUX_URL || 'http://localhost:3000/';

const DISTRO_MAP = {
  'ubuntu-kde-epiphany': { buttonText: 'Ubuntu Linux', chrootCmd: 'ubuntu', waitMs: 180000, profileDir: 'D:\\weblinux-disks\\phase23-startup-optimization\\.edge-profile-ubuntu' },
  'opensuse-tumbleweed-kde': { buttonText: 'openSUSE Tumbleweed', chrootCmd: 'opensuse-root', waitMs: 240000, profileDir: 'D:\\weblinux-disks\\phase23-startup-optimization\\.edge-profile-opensuse' },
};

async function runGuestCmd(page, cmd, timeoutMs = 8000) {
  return page.evaluate(
    async ({ c, t }) => {
      try {
        const res = await window.weblinuxAdapter.runCommand(c, t);
        return typeof res === 'string' ? res : (res?.out ?? res?.stdout ?? '');
      } catch (e) {
        return `[err] ${e?.message || e}`;
      }
    },
    { c: cmd, t: timeoutMs }
  );
}

async function diagnose(distroId) {
  const cfg = DISTRO_MAP[distroId];
  const outPath = `D:\\weblinux-disks\\phase33-compatibility-stabilization\\diag-${distroId}.json`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const browser = await chromium.launchPersistentContext(cfg.profileDir, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1620,980'],
  });

  const diag = { distroId, timestamp: new Date().toISOString(), status: 'running' };
  try {
    const page = browser.pages()[0] || (await browser.newPage());
    await page.addInitScript(() => {
      window.__p33LongTasks = [];
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) window.__p33LongTasks.push(e.duration);
        }).observe({ entryTypes: ['longtask'] });
      } catch {}
    });
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(`button:has-text("${cfg.buttonText}")`, { timeout: 30000 });
    const t0 = Date.now();
    await page.click(`button:has-text("${cfg.buttonText}")`);

    let readyRes = null;
    try {
      readyRes = await desktopReadiness.waitForDesktopReady(page, {
        chrootCmd: cfg.chrootCmd,
        timeoutMs: cfg.waitMs,
        settleAfterReadyMs: 1000,
      });
      diag.readinessStatus = 'ready';
      diag.bootMs = Date.now() - t0;
      diag.milestones = readyRes.milestones;
    } catch (err) {
      diag.readinessStatus = 'timeout';
      diag.bootMs = Date.now() - t0;
      diag.readinessError = err.message;
    }

    // Collect deep host + guest diagnostics regardless of timeout
    diag.hostState = await page.evaluate(() => ({
      adapterStatus: window.weblinuxAdapter?.status || null,
      displayBackend: window.rvDisplay?.backend?.() || null,
      displayStats: window.rvDisplay?.stats || null,
      windows: window.rvDisplay?.windowList?.() || [],
      surfaces: (window.rvDisplay?.windows?.() || []).map((s) => ({ id: s.id, kind: s.kind, layer: s.layer, w: s.w, h: s.h, title: s.title })),
      gpuStats: window.rvGpu?.stats || null,
      jitStats: window.linuxOs?.jit?.stats?.() || null,
      profiler: window.weblinuxProfiler?.snapshot?.() || null,
      longTasks: (window.__p33LongTasks || []).slice(-30),
    }));

    // Frame pacing over 4s
    diag.frameStats = await page.evaluate(() => new Promise((resolve) => {
      const deltas = [];
      let prev = performance.now();
      const end = prev + 4000;
      function step(now) {
        deltas.push(now - prev);
        prev = now;
        if (now < end) requestAnimationFrame(step);
        else {
          const sorted = deltas.slice(1).sort((a, b) => a - b);
          const avg = sorted.reduce((a, b) => a + b, 0) / (sorted.length || 1);
          resolve({
            samples: sorted.length,
            p50Ms: sorted.length ? Number(sorted[Math.floor(sorted.length * 0.5)].toFixed(2)) : 0,
            p95Ms: sorted.length ? Number(sorted[Math.floor(sorted.length * 0.95)].toFixed(2)) : 0,
            maxMs: sorted.length ? Number(sorted[sorted.length - 1].toFixed(2)) : 0,
            droppedOver25ms: sorted.filter((d) => d > 25).length,
            fps: avg > 0 ? Number((1000 / avg).toFixed(2)) : 0,
          });
        }
      }
      requestAnimationFrame(step);
    }));

    diag.guestPs = await runGuestCmd(page, `${cfg.chrootCmd} /bin/sh -c 'ps -eo pid,ppid,comm,args 2>/dev/null || ps aux 2>/dev/null | head -n 40'`, 8000);
    diag.guestEnvLogs = await runGuestCmd(page, `${cfg.chrootCmd} /bin/sh -c 'ls -la /tmp/runtime-root /run/user/0 2>/dev/null; tail -n 30 /tmp/plasma.log /root/.xsession-errors /tmp/qt.log 2>/dev/null'`, 8000);
    diag.status = 'ok';
  } catch (err) {
    diag.status = 'error';
    diag.error = err?.stack || err?.message || String(err);
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }
  fs.writeFileSync(outPath, JSON.stringify(diag, null, 2));
  console.log(JSON.stringify({ distroId, readinessStatus: diag.readinessStatus, bootMs: diag.bootMs, frameStats: diag.frameStats, windows: diag.hostState?.windows?.length, surfaces: diag.hostState?.surfaces?.length }, null, 2));
}

const target = process.argv[2] || 'ubuntu-kde-epiphany';
diagnose(target).catch((e) => { console.error(e); process.exit(1); });
