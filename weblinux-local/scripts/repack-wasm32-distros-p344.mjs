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
const STAGING_BASE = process.env.P344_STAGING_DIR || 'D:/weblinux-disks/p344-staging';

function walkDir(dir, prefix, outFiles, outDirs) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    const vpath = `${prefix}/${ent.name}`;
    if (ent.isDirectory()) {
      outDirs.push(vpath);
      walkDir(full, vpath, outFiles, outDirs);
    } else if (ent.isFile()) {
      outFiles.push({ vpath, full, mode: ent.name.endsWith('.py') ? 0o644 : 0o755 });
    }
  }
}

for (const { id, libc } of DISTROS) {
  const distroDir = path.join(ROOTFS_BASE, id);
  const manifestPath = path.join(distroDir, 'rootfs.json');
  const blobPath = path.join(distroDir, 'blob');
  if (!fs.existsSync(manifestPath) || !fs.existsSync(blobPath)) {
    throw new Error(`Missing rootfs bundle for ${id} at ${distroDir}`);
  }

  const origManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const origBlob = fs.readFileSync(blobPath);
  const stageDir = path.join(STAGING_BASE, libc);

  // Map by vpath so overlays cleanly replace existing entries
  const entryMap = new Map();
  const fileBuffers = new Map();

  for (const e of origManifest.entries) {
    if (e.p.includes('busybox') || e.p === '/bin/ash') continue;
    if (['/dev', '/proc', '/sys', '/tmp'].includes(e.p)) continue;
    entryMap.set(e.p, { ...e });
    if (e.t === 'f') {
      fileBuffers.set(e.p, origBlob.subarray(e.o, e.o + e.n));
    }
  }

  const ensureDir = (vpath, mode = 0o755) => {
    const parts = vpath.split('/').filter(Boolean);
    let cur = '';
    for (const part of parts) {
      cur += `/${part}`;
      if (!entryMap.has(cur)) {
        entryMap.set(cur, { p: cur, t: 'd', m: mode });
      }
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

  ensureDir('/usr/bin');
  ensureDir('/usr/lib');

  // Install real C PID 1 init binary
  const initBin = path.join(stageDir, 'sbin', 'weblinux-init');
  if (fs.existsSync(initBin)) {
    const buf = fs.readFileSync(initBin);
    addFile('/sbin/weblinux-init', buf, 0o755);
    addFile('/sbin/init', buf, 0o755);
  }

  // Install standalone GNU + SCM utilities
  const tools = ['grep', 'xz', 'bzip2', 'diff', 'patch', 'make', 'which', 'gawk', 'git'];
  for (const tool of tools) {
    const toolPath = path.join(stageDir, 'usr', 'bin', tool);
    if (!fs.existsSync(toolPath)) continue;
    const buf = fs.readFileSync(toolPath);
    addFile(`/usr/bin/${tool}`, buf, 0o755);
    addSymlink(`/bin/${tool}`, `../usr/bin/${tool}`);
  }
  if (entryMap.has('/usr/bin/xz')) {
    addSymlink('/usr/bin/unxz', 'xz');
    addSymlink('/usr/bin/xzcat', 'xz');
  }
  if (entryMap.has('/usr/bin/bzip2')) {
    addSymlink('/usr/bin/bunzip2', 'bzip2');
    addSymlink('/usr/bin/bzcat', 'bzip2');
  }
  if (entryMap.has('/usr/bin/gawk')) {
    addSymlink('/usr/bin/awk', 'gawk');
    addSymlink('/bin/awk', '../usr/bin/gawk');
  }

  // Install CPython 3.12.7 + stdlib when staged for this libc
  const pyBin = path.join(stageDir, 'usr', 'bin', 'python3');
  const pyLib = path.join(stageDir, 'usr', 'lib', 'python3.12');
  if (fs.existsSync(pyBin)) {
    addFile('/usr/bin/python3', fs.readFileSync(pyBin), 0o755);
    addSymlink('/usr/bin/python', 'python3');
    addSymlink('/bin/python3', '../usr/bin/python3');
    if (fs.existsSync(pyLib)) {
      const dirs = [];
      const files = [];
      walkDir(pyLib, '/usr/lib/python3.12', files, dirs);
      for (const d of dirs) ensureDir(d);
      ensureDir('/usr/lib/python3.12/lib-dynload');
      for (const f of files) addFile(f.vpath, fs.readFileSync(f.full), f.mode);
    }
  }

  // Add /etc/profile for clean PATH and GIT_PAGER
  addFile(
    '/etc/profile',
    Buffer.from(
      'export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\nexport GIT_PAGER=cat\nexport PAGER=cat\n',
      'utf8'
    ),
    0o644
  );

  // Concatenate blob cleanly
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
  console.log(
    `[OK] ${id} (${libc}): entries=${finalEntries.length}, blob=${(newBlob.length / (1024 * 1024)).toFixed(2)} MiB, hasBusyBox=false`
  );
}
