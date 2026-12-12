import fs from 'node:fs';
import path from 'node:path';

const DISTROS = [
  { id: 'debian-wasm32', libc: 'gnu' },
  { id: 'ubuntu-wasm32', libc: 'gnu' },
  { id: 'arch-wasm32', libc: 'gnu' },
  { id: 'fedora-wasm32', libc: 'gnu' },
  { id: 'opensuse-wasm32', libc: 'gnu' },
  { id: 'alpine-wasm32', libc: 'musl' },
];

const PRUNED_PATHS = new Set([
  '/usr/bin/rust-wasm32-smoke',
  '/usr/bin/rust-alloc-test',
  '/usr/bin/weblinux-rust-std-test',
  '/usr/bin/weblinux-info',
  '/usr/bin/weblinux-fs-check',
  '/usr/bin/weblinux-package-audit',
  '/usr/bin/weblinux-rust-bench',
  '/usr/bin/weblinux-c-bench',
  '/usr/bin/weblinux-c-calls-rust',
  '/usr/lib/libweblinux_c.so',
]);

const ROOTFS_BASE = process.env.WASM32_DISTROS_DIR || 'D:/weblinux-disks/wasm32-distros';
const STAGING_BASE = process.env.P347_STAGING_DIR || 'D:/weblinux-disks/p347-staging';

for (const { id, libc } of DISTROS) {
  const distroDir = path.join(ROOTFS_BASE, id);
  const manifestPath = path.join(distroDir, 'rootfs.json');
  const blobPath = path.join(distroDir, 'blob');
  const origManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const origBlob = fs.readFileSync(blobPath);

  const entryMap = new Map();
  const fileBuffers = new Map();
  let removedCount = 0;

  for (const e of origManifest.entries) {
    if (e.p.includes('busybox') || e.p === '/bin/ash') continue;
    if (['/dev', '/proc', '/sys', '/tmp'].includes(e.p)) continue;
    if (PRUNED_PATHS.has(e.p) || e.p.endsWith('.hwjs-link.log')) {
      removedCount++;
      continue;
    }
    entryMap.set(e.p, { ...e });
    if (e.t === 'f') fileBuffers.set(e.p, origBlob.subarray(e.o, e.o + e.n));
  }

  // Ensure retained production utility /usr/bin/weblinux-verify is present
  const verifySrc = path.join(STAGING_BASE, libc, 'usr', 'bin', 'weblinux-verify');
  if (fs.existsSync(verifySrc)) {
    const buf = fs.readFileSync(verifySrc);
    entryMap.set('/usr/bin/weblinux-verify', { p: '/usr/bin/weblinux-verify', t: 'f', m: 0o755, o: 0, n: buf.length });
    fileBuffers.set('/usr/bin/weblinux-verify', buf);
  }

  const chunks = [];
  let offset = 0;
  const finalEntries = [];
  for (const e of entryMap.values()) {
    if (e.t === 'f') {
      const buf = fileBuffers.get(e.p);
      finalEntries.push({ p: e.p, t: 'f', m: e.m, o: offset, n: buf.length });
      chunks.push(buf);
      offset += buf.length;
    } else {
      finalEntries.push(e);
    }
  }

  const newBlob = Buffer.concat(chunks);
  const newManifest = {
    schemaVersion: 1,
    distroId: id,
    libc: origManifest.libc,
    hasBusyBox: false,
    blobBytes: newBlob.length,
    entries: finalEntries,
  };
  fs.writeFileSync(`${blobPath}.tmp`, newBlob);
  fs.writeFileSync(`${manifestPath}.tmp`, JSON.stringify(newManifest));
  fs.renameSync(`${blobPath}.tmp`, blobPath);
  fs.renameSync(`${manifestPath}.tmp`, manifestPath);
  const savedMiB = ((origBlob.length - newBlob.length) / (1024 * 1024)).toFixed(2);
  console.log(
    `[OK] ${id} (${libc}): removed=${removedCount}, entries=${finalEntries.length}, blob=${(newBlob.length / (1024 * 1024)).toFixed(2)} MiB (saved ${savedMiB} MiB)`
  );
}
