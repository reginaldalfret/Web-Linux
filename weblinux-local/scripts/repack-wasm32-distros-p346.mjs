import fs from 'node:fs';
import path from 'node:path';

const DISTROS = [
  { id: 'debian-wasm32', libc: 'glibc' },
  { id: 'ubuntu-wasm32', libc: 'glibc' },
  { id: 'arch-wasm32', libc: 'glibc' },
  { id: 'fedora-wasm32', libc: 'glibc' },
  { id: 'opensuse-wasm32', libc: 'glibc' },
  { id: 'alpine-wasm32', libc: 'musl' },
];

const ROOTFS_BASE = process.env.WASM32_DISTROS_DIR || 'D:/weblinux-disks/wasm32-distros';
const STAGING_BASE = process.env.P346_STAGING_DIR || 'D:/weblinux-disks/p346-staging';

function walkDir(dir, prefix, outFiles, outDirs) {
  if (!fs.existsSync(dir)) return;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const vpath = `${prefix}/${ent.name}`;
    if (ent.isDirectory()) {
      outDirs.push(vpath);
      walkDir(full, vpath, outFiles, outDirs);
    } else if (ent.isFile()) {
      outFiles.push({ vpath, full, mode: ent.name.endsWith('.sh') || vpath.startsWith('/usr/bin/') || vpath.startsWith('/sbin/') ? 0o755 : 0o644 });
    }
  }
}

for (const { id, libc } of DISTROS) {
  const distroDir = path.join(ROOTFS_BASE, id);
  const manifestPath = path.join(distroDir, 'rootfs.json');
  const blobPath = path.join(distroDir, 'blob');
  const origManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const origBlob = fs.readFileSync(blobPath);

  const entryMap = new Map();
  const fileBuffers = new Map();
  for (const e of origManifest.entries) {
    if (e.p.includes('busybox') || e.p === '/bin/ash') continue;
    if (['/dev', '/proc', '/sys', '/tmp'].includes(e.p)) continue;
    entryMap.set(e.p, { ...e });
    if (e.t === 'f') fileBuffers.set(e.p, origBlob.subarray(e.o, e.o + e.n));
  }

  const ensureDir = (vpath, mode = 0o755) => {
    const parts = vpath.split('/').filter(Boolean);
    let cur = '';
    for (const part of parts) {
      cur += `/${part}`;
      if (!entryMap.has(cur)) entryMap.set(cur, { p: cur, t: 'd', m: mode });
    }
  };
  const addFile = (vpath, buf, mode = 0o755) => {
    const parent = path.posix.dirname(vpath);
    if (parent !== '/') ensureDir(parent);
    entryMap.set(vpath, { p: vpath, t: 'f', m: mode, o: 0, n: buf.length });
    fileBuffers.set(vpath, buf);
  };
  const addSymlink = (vpath, target) => {
    const parent = path.posix.dirname(vpath);
    if (parent !== '/') ensureDir(parent);
    fileBuffers.delete(vpath);
    entryMap.set(vpath, { p: vpath, t: 'l', m: 0o777, target });
  };

  // Overlay distro-specific Phase 34.6 staging directory (common/<libc> + distro/<id>)
  for (const layerDir of [path.join(STAGING_BASE, libc), path.join(STAGING_BASE, id)]) {
    const files = [];
    const dirs = [];
    walkDir(layerDir, '', files, dirs);
    for (const d of dirs) ensureDir(d);
    for (const f of files) addFile(f.vpath, fs.readFileSync(f.full), f.mode);
  }

  if (id === 'debian-wasm32' || id === 'ubuntu-wasm32') {
    addSymlink('/usr/bin/gtar', 'tar');
    addSymlink('/sbin/ldconfig', '../bin/true');
    ensureDir('/var/lib/dpkg/updates');
    ensureDir('/var/lib/dpkg/info');
  } else if (id === 'alpine-wasm32') {
    ensureDir('/lib/apk/db');
    ensureDir('/run/openrc');
    addFile('/etc/apk/repositories', Buffer.from('/var/cache/apk-repo\n'), 0o644);
    addFile('/etc/apk/arch', Buffer.from('wasm32\n'), 0o644);
    addFile('/etc/apk/world', Buffer.from(''), 0o644);
    addFile('/lib/apk/db/installed', Buffer.from(''), 0o644);
    addFile('/lib/apk/db/scripts.tar', Buffer.from(''), 0o644);
    addFile('/lib/apk/db/triggers', Buffer.from(''), 0o644);
  } else if (id === 'arch-wasm32') {
    ensureDir('/var/lib/pacman/sync');
    addFile('/etc/pacman.conf', Buffer.from('[options]\nArchitecture = wasm32\nSigLevel = Never\nDBPath = /var/lib/pacman/\nCacheDir = /var/cache/pacman/pkg/\n'), 0o644);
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
  console.log(`[OK] ${id} (${libc}): entries=${finalEntries.length}, blob=${(newBlob.length / (1024 * 1024)).toFixed(2)} MiB, hasBusyBox=false`);
}
