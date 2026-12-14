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

const ROOTFS_BASE = process.env.WASM32_DISTROS_DIR || 'D:/weblinux-disks/wasm32-distros';
const STAGING_BASE = process.env.P350_STAGING_DIR || 'D:/weblinux-disks/p350-staging';

for (const { id, libc } of DISTROS) {
  const distroDir = path.join(ROOTFS_BASE, id);
  const manifestPath = path.join(distroDir, 'rootfs.json');
  const blobPath = path.join(distroDir, 'blob');
  const origManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const origBlob = fs.readFileSync(blobPath);

  const entryMap = new Map();
  const fileBuffers = new Map();
  for (const e of origManifest.entries) {
    if (e.p === '/usr/bin/p350-abi-probe' || e.p === '/usr/bin/p350-cxx-probe') continue;
    entryMap.set(e.p, { ...e });
    if (e.t === 'f') fileBuffers.set(e.p, origBlob.subarray(e.o, e.o + e.n));
  }

  for (const bin of ['p350-wayland-compositor', 'p350-wayland-client']) {
    const src = path.join(STAGING_BASE, libc, 'usr', 'bin', bin);
    const buf = fs.readFileSync(src);
    entryMap.set(`/usr/bin/${bin}`, { p: `/usr/bin/${bin}`, t: 'f', m: 0o755, o: 0, n: buf.length });
    fileBuffers.set(`/usr/bin/${bin}`, buf);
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
  console.log(`[OK] ${id} (${libc}): entries=${finalEntries.length}, blob=${(newBlob.length / (1024 * 1024)).toFixed(2)} MiB`);
}
