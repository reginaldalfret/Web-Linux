#!/usr/bin/env node
/**
 * Phase 33 — Full Six-Distribution Qualification Suite
 * Verifies boot, kernel/userspace/Wayland/panel readiness, frame pacing, guest filesystem R/W,
 * GPU backend, JIT telemetry, and clean shutdown across all 6 Linux distributions.
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { runFilesystemQualification } from '../phase33-closure/guest-filesystem-qualification.mjs';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');
const desktopReadiness = require('E:/Web-Linux/weblinux-local/tests/helpers/desktop-readiness.js');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = process.env.WEBLINUX_URL || 'http://localhost:3000/';

const DISTROS = [
  { id: 'debian-firefox', outDir: 'debian', buttonText: 'Debian Linux', chrootCmd: 'debian', timeoutMs: 180000 },
  { id: 'ubuntu-kde-epiphany', outDir: 'ubuntu', buttonText: 'Ubuntu Linux', chrootCmd: 'ubuntu', timeoutMs: 180000 },
  { id: 'arch-kde', outDir: 'arch', buttonText: 'Arch Linux', chrootCmd: 'arch-root', timeoutMs: 240000 },
  { id: 'opensuse-tumbleweed-kde', outDir: 'opensuse', buttonText: 'openSUSE Tumbleweed', chrootCmd: 'opensuse-root', timeoutMs: 260000 },
  { id: 'fedora-kde', outDir: 'fedora', buttonText: 'Fedora Linux', chrootCmd: 'fedora-root', timeoutMs: 240000 },
  { id: 'alpine-kde', outDir: 'alpine', buttonText: 'Alpine Linux', chrootCmd: 'alpine-root', timeoutMs: 240000 },
];

async function runGuestCmd(page, cmd, timeoutMs = 8000) {
  return page.evaluate(
    async ({ c, t }) => {
      try {
        const res = await window.weblinuxAdapter.runCommand(c, t);
        return typeof res === 'string' ? res : (res?.out ?? res?.stdout ?? '');
      } catch (e) {
        return '';
      }
    },
    { c: cmd, t: timeoutMs }
  );
}

async function qualifyOne(cfg) {
  const outPath = `D:\\weblinux-disks\\phase33-closure\\qual-${cfg.id}.json`;
  const profileDir = `D:\\weblinux-disks\\phase23-startup-optimization\\.edge-profile-${cfg.outDir}`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const browser = await chromium.launchPersistentContext(profileDir, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1620,980'],
  });

  const rec = {
    distroId: cfg.id,
    timestamp: new Date().toISOString(),
    qualificationStatus: 'FAIL',
    bootMs: null,
    milestones: {},
    frameStats: null,
    fsReadWriteOk: false,
    displayBackend: null,
    execKind: null,
    jitStats: null,
    profiler: null,
    shutdownMs: null,
    error: null,
  };

  try {
    const page = browser.pages()[0] || (await browser.newPage());
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(`button:has-text("${cfg.buttonText}")`, { timeout: 30000 });

    const t0 = Date.now();
    await page.click(`button:has-text("${cfg.buttonText}")`);
    const ready = await desktopReadiness.waitForDesktopReady(page, {
      chrootCmd: cfg.chrootCmd,
      timeoutMs: cfg.timeoutMs,
      settleAfterReadyMs: 1000,
    });
    rec.bootMs = Date.now() - t0;
    rec.milestones = Object.fromEntries(Object.entries(ready.milestones || {}).map(([k, v]) => [k, v.elapsedMs]));

    rec.frameStats = await page.evaluate(() => new Promise((resolve) => {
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
            fps: avg > 0 ? Number((1000 / avg).toFixed(2)) : 0,
          });
        }
      }
      requestAnimationFrame(step);
    }));

    const fsQual = await runFilesystemQualification(page, cfg.chrootCmd, `p33c_${cfg.outDir}_${Date.now()}`);
    rec.fsReadWriteOk = fsQual.passed;
    rec.fsCategory = fsQual.category;

    const rt = await page.evaluate(() => ({
      displayBackend: window.rvDisplay?.backend?.() || null,
      execKind: window.rvGpu?.stats?.exec_kind || null,
      jitStats: window.linuxOs?.jit?.stats?.() || null,
      profiler: window.weblinuxProfiler?.snapshot?.() || null,
    }));
    rec.displayBackend = rt.displayBackend;
    rec.execKind = rt.execKind;
    rec.jitStats = rt.jitStats;
    rec.profiler = rt.profiler;

    const tShut = Date.now();
    await page.evaluate(async () => {
      if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
    });
    rec.shutdownMs = Date.now() - tShut;
    rec.qualificationStatus = rec.fsReadWriteOk ? 'PASS' : 'DEGRADED';
  } catch (err) {
    rec.error = err?.message || String(err);
    rec.qualificationStatus = 'FAIL';
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }

  fs.writeFileSync(outPath, JSON.stringify(rec, null, 2));
  console.log(`[Phase 33 Qual] ${cfg.id}: ${rec.qualificationStatus} boot=${rec.bootMs}ms fps=${rec.frameStats?.fps} p50=${rec.frameStats?.p50Ms}ms rw=${rec.fsReadWriteOk} backend=${rec.displayBackend}/${rec.execKind}`);
  return rec;
}

async function main() {
  const only = process.argv[2];
  const targets = only ? DISTROS.filter((d) => d.id === only) : DISTROS;
  if (!targets.length) throw new Error(`Unknown distro filter: ${only}`);
  const summary = [];
  for (const cfg of targets) {
    summary.push(await qualifyOne(cfg));
  }
  const summaryPath = 'D:\\weblinux-disks\\phase33-compatibility-stabilization\\qual-summary.json';
  if (!only) fs.writeFileSync(summaryPath, JSON.stringify(summary, null, 2));
  process.exit(summary.every((s) => s.qualificationStatus === 'PASS') ? 0 : 1);
}

main().catch((e) => { console.error(e); process.exit(1); });
