#!/usr/bin/env node
/**
 * Phase 33.1 — Independent Guest Filesystem & TTY Diagnostic Qualification
 * Separates TTY/harness capture failures from genuine Linux guest filesystem failures.
 *
 * Categories:
 *   SHELL_UNAVAILABLE | COMMAND_NOT_SUBMITTED | COMMAND_TIMEOUT | TTY_CAPTURE_FAILURE |
 *   EXIT_CODE_UNAVAILABLE | FILESYSTEM_READ_FAILURE | FILESYSTEM_WRITE_FAILURE |
 *   FILESYSTEM_CONTENT_MISMATCH | FILESYSTEM_RENAME_FAILURE | FILESYSTEM_DELETE_FAILURE | PASS
 */

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('E:/Web-Linux/node_modules/playwright');
const desktopReadiness = require('E:/Web-Linux/weblinux-local/tests/helpers/desktop-readiness.js');

const EDGE_PATH = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const BASE_URL = process.env.WEBLINUX_URL || 'http://localhost:3000/';

const DISTRO_CFG = {
  'debian-firefox': { outDir: 'debian', buttonText: 'Debian Linux', chrootCmd: 'debian', timeoutMs: 180000 },
  'ubuntu-kde-epiphany': { outDir: 'ubuntu', buttonText: 'Ubuntu Linux', chrootCmd: 'ubuntu', timeoutMs: 180000 },
  'arch-kde': { outDir: 'arch', buttonText: 'Arch Linux', chrootCmd: 'arch-root', timeoutMs: 240000 },
  'opensuse-tumbleweed-kde': { outDir: 'opensuse', buttonText: 'openSUSE Tumbleweed', chrootCmd: 'opensuse-root', timeoutMs: 260000 },
  'fedora-kde': { outDir: 'fedora', buttonText: 'Fedora Linux', chrootCmd: 'fedora-root', timeoutMs: 240000 },
  'alpine-kde': { outDir: 'alpine', buttonText: 'Alpine Linux', chrootCmd: 'alpine-root', timeoutMs: 240000 },
};

async function execDetailed(page, cmd, timeoutMs = 15000) {
  return page.evaluate(
    async ({ c, t }) => {
      if (!window.weblinuxAdapter) return { submitted: false, error: 'no_adapter' };
      const st = window.weblinuxAdapter.status;
      if (!st?.shellReady) return { submitted: false, error: 'shell_not_ready', adapterState: st?.state };
      try {
        const res = await window.weblinuxAdapter.runCommand(c, t);
        return {
          submitted: true,
          rc: res?.rc ?? res?.exitCode ?? null,
          timedOut: Boolean(res?.timedOut),
          stdout: res?.stdout ?? res?.out ?? '',
          stderr: res?.stderr ?? '',
          ms: res?.ms ?? res?.executionTimeMs ?? null,
        };
      } catch (e) {
        return { submitted: false, error: e?.message || String(e) };
      }
    },
    { c: cmd, t: timeoutMs }
  );
}

export async function runFilesystemQualification(page, chrootCmd, uniqueTag = `p33c_${Date.now()}`) {
  const result = {
    category: 'PASS',
    uniqueTag,
    steps: {},
    passed: false,
  };

  // 1. Confirm shell responsiveness via deterministic echo token (in guest root shell)
  const ping = await execDetailed(page, `echo P33_PING_${uniqueTag}`, 15000);
  result.steps.shellPing = ping;
  if (!ping.submitted) {
    result.category = ping.error === 'shell_not_ready' ? 'SHELL_UNAVAILABLE' : 'COMMAND_NOT_SUBMITTED';
    return result;
  }
  if (ping.timedOut) {
    result.category = 'COMMAND_TIMEOUT';
    return result;
  }
  if (ping.rc === null) {
    result.category = 'EXIT_CODE_UNAVAILABLE';
    return result;
  }
  if (!ping.stdout.includes(`P33_PING_${uniqueTag}`)) {
    result.category = 'TTY_CAPTURE_FAILURE';
    return result;
  }

  // 2. Determine target /tmp path inside guest distro chroot (or /tmp if root)
  const distroDirMap = {
    debian: '/debian',
    ubuntu: '/ubuntu',
    'arch-root': '/arch',
    'opensuse-root': '/opensuse',
    'fedora-root': '/fedora',
    'alpine-root': '/alpine',
  };
  const chrootBase = distroDirMap[chrootCmd] || '';
  const dir = `${chrootBase}/tmp/${uniqueTag}`;
  const payload = `weblinux_p33_${uniqueTag}`;

  // Execute short (<140 char), vfork-free commands sequentially so N_TTY never truncates or hits vfork()
  const steps = [
    { name: 'mkdir', cmd: `mkdir -p ${dir}`, failCat: 'FILESYSTEM_WRITE_FAILURE' },
    { name: 'write', cmd: `printf '%s\\n' '${payload}' > ${dir}/orig.txt`, failCat: 'FILESYSTEM_WRITE_FAILURE' },
    { name: 'read1', cmd: `grep -qx '${payload}' ${dir}/orig.txt && echo READ1_OK`, expect: 'READ1_OK', failCat: 'FILESYSTEM_CONTENT_MISMATCH' },
    { name: 'rename', cmd: `mv ${dir}/orig.txt ${dir}/renamed.txt`, failCat: 'FILESYSTEM_RENAME_FAILURE' },
    { name: 'read2', cmd: `grep -qx '${payload}' ${dir}/renamed.txt && echo READ2_OK`, expect: 'READ2_OK', failCat: 'FILESYSTEM_CONTENT_MISMATCH' },
    { name: 'copy', cmd: `cp ${dir}/renamed.txt ${dir}/copy.txt`, failCat: 'FILESYSTEM_WRITE_FAILURE' },
    { name: 'read3', cmd: `grep -qx '${payload}' ${dir}/copy.txt && echo READ3_OK`, expect: 'READ3_OK', failCat: 'FILESYSTEM_CONTENT_MISMATCH' },
    { name: 'delete', cmd: `rm -f ${dir}/renamed.txt ${dir}/copy.txt && rmdir ${dir}`, failCat: 'FILESYSTEM_DELETE_FAILURE' },
  ];

  result.steps.lifecycle = {};
  for (const st of steps) {
    const r = await execDetailed(page, st.cmd, 15000);
    result.steps.lifecycle[st.name] = r;
    if (!r.submitted) { result.category = 'COMMAND_NOT_SUBMITTED'; return result; }
    if (r.timedOut) { result.category = 'COMMAND_TIMEOUT'; return result; }
    if (r.rc === null) { result.category = 'EXIT_CODE_UNAVAILABLE'; return result; }
    if (r.rc !== 0) { result.category = st.failCat; return result; }
    if (st.expect && !r.stdout.includes(st.expect)) {
      result.category = 'TTY_CAPTURE_FAILURE';
      return result;
    }
  }

  result.category = 'PASS';
  result.passed = true;
  return result;
}

async function main() {
  const distroId = process.argv[2] || 'debian-firefox';
  const verifyPersistence = process.argv.includes('--persistence');
  const cfg = DISTRO_CFG[distroId];
  if (!cfg) throw new Error(`Unknown distro: ${distroId}`);

  const outPath = `D:\\weblinux-disks\\phase33-closure\\fs-${distroId}.json`;
  const profileDir = `D:\\weblinux-disks\\phase23-startup-optimization\\.edge-profile-${cfg.outDir}`;
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const browser = await chromium.launchPersistentContext(profileDir, {
    executablePath: EDGE_PATH,
    headless: false,
    viewport: { width: 1600, height: 906 },
    args: ['--no-first-run', '--no-default-browser-check', '--window-size=1620,980'],
  });

  const out = { distroId, timestamp: new Date().toISOString(), status: 'FAIL' };
  try {
    const page = browser.pages()[0] || (await browser.newPage());
    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForSelector(`button:has-text("${cfg.buttonText}")`, { timeout: 30000 });
    await page.click(`button:has-text("${cfg.buttonText}")`);
    await desktopReadiness.waitForDesktopReady(page, {
      chrootCmd: cfg.chrootCmd,
      timeoutMs: cfg.timeoutMs,
      settleAfterReadyMs: 1000,
    });

    out.qualification = await runFilesystemQualification(page, cfg.chrootCmd);
    out.status = out.qualification.passed ? 'PASS' : out.qualification.category;

    if (verifyPersistence && out.qualification.passed) {
      const tag = `persist_${Date.now()}`;
      const writePersist = await execDetailed(
        page,
        `${cfg.chrootCmd} /bin/sh -c "mkdir -p /root/.p33_persist && echo ${tag} >/root/.p33_persist/marker && sync"`,
        15000
      );
      out.persistenceWrite = writePersist;
      await page.evaluate(async () => {
        if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
      });
    } else {
      await page.evaluate(async () => {
        if (window.weblinuxAdapter?.shutdown) await window.weblinuxAdapter.shutdown();
      });
    }
  } catch (err) {
    out.error = err?.message || String(err);
  } finally {
    await Promise.race([browser.close().catch(() => {}), new Promise((r) => setTimeout(r, 4000))]);
  }

  fs.writeFileSync(outPath, JSON.stringify(out, null, 2));
  console.log(`[Phase 33.1 FS Qual] ${distroId}: ${out.status} (category=${out.qualification?.category})`);
  process.exit(out.status === 'PASS' ? 0 : 1);
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
