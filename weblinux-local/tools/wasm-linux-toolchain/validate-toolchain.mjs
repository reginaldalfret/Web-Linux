#!/usr/bin/env node
/**
 * Phase 34 — Toolchain & Kernel Artifact Validator
 * Validates host build tools, checks upstream reference availability, and verifies
 * the existing vmlinux-wasm64_nommu.wasm binary structure (imports/exports/SHA-256).
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execSync } from 'node:child_process';

function findTool(name) {
  try {
    const out = execSync(process.platform === 'win32' ? `where ${name}` : `which ${name}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return out.split(/\r?\n/)[0] || null;
  } catch {
    return null;
  }
}

export function validateToolchain(rootDir = process.cwd()) {
  const manifestPath = path.join(rootDir, 'tools/wasm-linux-toolchain/toolchain-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));

  const hostTools = {};
  for (const t of ['clang', 'cmake', 'ninja', 'make', 'python', 'wsl', 'docker']) {
    hostTools[t] = findTool(t);
  }

  const kernelPath = path.join(rootDir, manifest.legacyKernel.artifact);
  const kernelBuf = fs.readFileSync(kernelPath);
  const kernelSha256 = crypto.createHash('sha256').update(kernelBuf).digest('hex');
  const mod = new WebAssembly.Module(kernelBuf);
  const imports = WebAssembly.Module.imports(mod);
  const exports = WebAssembly.Module.exports(mod);

  return {
    manifestVersion: manifest.schemaVersion,
    hostTools,
    kernelArtifact: {
      path: manifest.legacyKernel.artifact,
      sizeBytes: kernelBuf.byteLength,
      sha256: kernelSha256,
      sha256Match: kernelSha256 === manifest.legacyKernel.sha256,
      wasmValid: WebAssembly.validate(kernelBuf),
      importsCount: imports.length,
      exportsCount: exports.length,
      hasStartKernel: exports.some((e) => e.name === 'start_kernel'),
      hasSyscall0: exports.some((e) => e.name === 'wasm_syscall_0'),
    },
    upstreamBlocked: manifest.upstreamReferences.brintosHwjsCc.status.includes('unavailable'),
  };
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'));
if (isDirect) {
  console.log(JSON.stringify(validateToolchain(), null, 2));
}
