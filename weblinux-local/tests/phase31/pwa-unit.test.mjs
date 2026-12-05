import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const WEB_DIR = path.resolve('apps/web');
const PUBLIC_DIR = path.join(WEB_DIR, 'public');
const DIST_DIR = path.join(WEB_DIR, 'dist');

function readPngDimensions(filePath) {
  const buf = fs.readFileSync(filePath);
  assert.deepEqual([...buf.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 'Valid PNG header');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height };
}

test('Phase 31.1: manifest.webmanifest exists, is valid JSON, and has required PWA fields', () => {
  const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
  assert.ok(fs.existsSync(manifestPath));
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(m.name, 'Web Linux');
  assert.equal(m.short_name, 'WebLinux');
  assert.equal(m.display, 'standalone');
  assert.equal(m.start_url, './');
  assert.equal(m.scope, './');
  assert.ok(m.theme_color);
  assert.ok(m.background_color);
  assert.ok(Array.isArray(m.icons) && m.icons.length >= 3);
});

test('Phase 31.2: PWA icons exist with exact PNG dimensions (192x192, 512x512, 512x512 maskable)', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, 'manifest.webmanifest'), 'utf8'));
  const byPurpose = new Map(m.icons.map((i) => [`${i.sizes}-${i.purpose}`, i]));
  assert.ok(byPurpose.has('192x192-any'));
  assert.ok(byPurpose.has('512x512-any'));
  assert.ok(byPurpose.has('512x512-maskable'));

  for (const icon of m.icons) {
    assert.equal(icon.type, 'image/png');
    const p = path.join(PUBLIC_DIR, icon.src);
    assert.ok(fs.existsSync(p), `Missing icon file ${p}`);
    const [ew, eh] = icon.sizes.split('x').map(Number);
    const actual = readPngDimensions(p);
    assert.equal(actual.width, ew);
    assert.equal(actual.height, eh);
  }
});

test('Phase 31.3: sw.js preserves Range requests, /disk/ pipeline, and safe update lifecycle', () => {
  const swSrc = fs.readFileSync(path.join(PUBLIC_DIR, 'sw.js'), 'utf8');
  assert.match(swSrc, /request\.headers\.has\(['"]range['"]\)/);
  assert.match(swSrc, /url\.pathname\.includes\(['"]\/disk\/['"]\)/);
  assert.match(swSrc, /ACTIVATE_UPDATE/);
  assert.match(swSrc, /weblinux-/);
  // Must not call skipWaiting() unconditionally inside install
  const installBlock = swSrc.slice(swSrc.indexOf("addEventListener('install'"), swSrc.indexOf("addEventListener('activate'"));
  assert.equal(/self\.skipWaiting\s*\(/.test(installBlock), false, 'install handler must not auto-skipWaiting');
});

test('Phase 31.4: production dist contains precache-manifest.json, sw.js, manifest, and icons without dist/disk', () => {
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'precache-manifest.json')));
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'sw.js')));
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'manifest.webmanifest')));
  assert.ok(fs.existsSync(path.join(DIST_DIR, 'icons/icon-192.png')));
  assert.equal(fs.existsSync(path.join(DIST_DIR, 'disk')), false, 'dist/disk must not be copied into build output');
  const pm = JSON.parse(fs.readFileSync(path.join(DIST_DIR, 'precache-manifest.json'), 'utf8'));
  assert.ok(pm.version.startsWith('v31-'));
  assert.ok(pm.shellAssets.some((a) => a.startsWith('./assets/index-') && a.endsWith('.js')));
  assert.ok(pm.shellAssets.some((a) => a.startsWith('./assets/index-') && a.endsWith('.css')));
});
