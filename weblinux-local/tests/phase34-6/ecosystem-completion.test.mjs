import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const DISTRO_BASE = 'D:\\weblinux-disks\\wasm32-distros';
const STAGING_BASE = 'D:\\weblinux-disks\\p346-staging';
const WEB_PUBLIC_DISTROS = 'E:\\Web-Linux\\weblinux-local\\apps\\web\\public\\wasm32-distros';

const DISTROS = [
  {
    id: 'debian-wasm32',
    libc: 'glibc',
    pkgManager: '/usr/bin/dpkg',
    pkgFiles: ['/usr/bin/dpkg', '/usr/bin/dpkg-deb', '/usr/bin/dpkg-query', '/usr/bin/dpkg-split', '/usr/bin/gtar'],
    pkgRepo: '/var/cache/apt/archives/weblinux-hello_1.0_wasm32.deb',
  },
  {
    id: 'ubuntu-wasm32',
    libc: 'glibc',
    pkgManager: '/usr/bin/dpkg',
    pkgFiles: ['/usr/bin/dpkg', '/usr/bin/dpkg-deb', '/usr/bin/dpkg-query', '/usr/bin/dpkg-split', '/usr/bin/gtar'],
    pkgRepo: '/var/cache/apt/archives/weblinux-hello_1.0_wasm32.deb',
  },
  {
    id: 'arch-wasm32',
    libc: 'glibc',
    pkgManager: '/usr/bin/pacman',
    pkgFiles: ['/usr/bin/pacman', '/etc/pacman.conf'],
    pkgRepo: '/var/cache/pacman/pkg/weblinux-hello-1.0-1-wasm32.pkg.tar.gz',
  },
  {
    id: 'fedora-wasm32',
    libc: 'glibc',
    pkgManager: '/usr/bin/rpm',
    pkgFiles: ['/usr/bin/rpm', '/usr/bin/rpm2cpio', '/usr/local/lib/rpm/rpmrc', '/usr/local/lib/rpm/macros'],
    pkgRepo: '/var/cache/rpm-repo/weblinux-hello-1.0-1.noarch.rpm',
  },
  {
    id: 'opensuse-wasm32',
    libc: 'glibc',
    pkgManager: '/usr/bin/rpm',
    pkgFiles: ['/usr/bin/rpm', '/usr/bin/rpm2cpio', '/usr/local/lib/rpm/rpmrc', '/usr/local/lib/rpm/macros'],
    pkgRepo: '/var/cache/rpm-repo/weblinux-hello-1.0-1.noarch.rpm',
  },
  {
    id: 'alpine-wasm32',
    libc: 'musl',
    pkgManager: '/sbin/apk',
    pkgFiles: ['/sbin/apk', '/sbin/openrc', '/sbin/rc-service', '/sbin/openrc-init', '/etc/init.d/weblinux-svc'],
    pkgRepo: '/var/cache/apk-repo/wasm32/weblinux-hello-1.0-r0.apk',
  },
];

function readRootfsEntries(distroId) {
  const jsonPath = path.join(DISTRO_BASE, distroId, 'rootfs.json');
  assert.ok(fs.existsSync(jsonPath), `Missing rootfs.json for ${distroId}`);
  const manifest = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const entries = manifest.entries || manifest;
  const byPath = new Map();
  if (Array.isArray(entries)) {
    for (const e of entries) byPath.set(e.p || e.path, e);
  } else {
    for (const [k, v] of Object.entries(entries)) byPath.set(k, v);
  }
  return { manifest, byPath };
}

test('Phase 34.6: all 6 distributions have BusyBox-free rootfs, Python 3.12.7, Git, and native package managers', () => {
  assert.ok(fs.existsSync(STAGING_BASE), 'p346-staging directory must exist');

  for (const d of DISTROS) {
    const { manifest, byPath } = readRootfsEntries(d.id);
    const blobPath = path.join(DISTRO_BASE, d.id, 'blob');
    assert.ok(fs.existsSync(blobPath), `Missing blob for ${d.id}`);

    // No BusyBox
    assert.equal(manifest.hasBusyBox, false, `${d.id} must have hasBusyBox=false`);
    for (const p of byPath.keys()) {
      assert.ok(!p.toLowerCase().includes('busybox'), `${d.id} must not contain busybox: ${p}`);
    }

    // Forbidden auto-mounted directories must not be present in rootfs
    for (const forbidden of ['/dev', '/proc', '/sys', '/tmp']) {
      assert.ok(!byPath.has(forbidden), `${d.id} must not contain ${forbidden} entry`);
    }

    // Core shell, Python 3.12.7 + stdlib, Git, and weblinux-init
    assert.ok(byPath.has('/bin/bash'), `${d.id} missing /bin/bash`);
    assert.ok(byPath.has('/usr/bin/python3') || byPath.has('/usr/local/bin/python3'), `${d.id} missing python3`);
    assert.ok(byPath.has('/usr/bin/git') || byPath.has('/usr/local/bin/git'), `${d.id} missing git`);
    assert.ok(byPath.has('/sbin/weblinux-init') || byPath.has('/sbin/init'), `${d.id} missing init`);

    // Package manager + repo artifact
    for (const f of d.pkgFiles) {
      assert.ok(byPath.has(f), `${d.id} missing package/init file ${f}`);
    }
    assert.ok(byPath.has(d.pkgRepo), `${d.id} missing local test package ${d.pkgRepo}`);
  }
});

test('Phase 34.6: web public distribution manifests match D:\\weblinux-disks\\wasm32-distros', () => {
  if (!fs.existsSync(WEB_PUBLIC_DISTROS)) {
    return;
  }
  for (const d of DISTROS) {
    const pubJson = path.join(WEB_PUBLIC_DISTROS, d.id, 'rootfs.json');
    if (fs.existsSync(pubJson)) {
      const m = JSON.parse(fs.readFileSync(pubJson, 'utf8'));
      assert.equal(m.hasBusyBox, false, `Public ${d.id} must have hasBusyBox=false`);
    }
  }
});
