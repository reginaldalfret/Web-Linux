import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB = path.join(ROOT, 'apps', 'web');

test('Phase 34.8.1: Next.js App Router, PostCSS, and package scripts are configured', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(WEB, 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies.next, 'next dependency missing');
  assert.equal(pkg.scripts.dev, 'next dev --port 3000');
  assert.equal(pkg.scripts.build, 'next build');
  assert.equal(pkg.scripts.start, 'next start --port 3000');
  assert.equal(pkg.scripts.lint, 'next lint');

  assert.ok(fs.existsSync(path.join(WEB, 'next.config.ts')));
  assert.ok(fs.existsSync(path.join(WEB, 'postcss.config.mjs')));
  const nextCfg = fs.readFileSync(path.join(WEB, 'next.config.ts'), 'utf8');
  assert.match(nextCfg, /Cross-Origin-Opener-Policy/);
  assert.match(nextCfg, /same-origin/);
  assert.match(nextCfg, /Cross-Origin-Embedder-Policy/);
  assert.match(nextCfg, /require-corp/);
  assert.match(nextCfg, /externalDir:\s*true/);
});

test('Phase 34.8.2: App Router pages, client-only runtime boundary, and route handlers exist', () => {
  assert.equal(fs.existsSync(path.join(WEB, 'src', 'pages')), false, 'legacy src/pages must be moved to src/views');
  assert.ok(fs.existsSync(path.join(WEB, 'src', 'views', 'Landing.tsx')));
  assert.ok(fs.existsSync(path.join(WEB, 'src', 'app', 'layout.tsx')));
  assert.ok(fs.existsSync(path.join(WEB, 'src', 'app', 'ClientAppBoundary.tsx')));

  const boundary = fs.readFileSync(path.join(WEB, 'src', 'app', 'ClientAppBoundary.tsx'), 'utf8');
  assert.match(boundary, /ssr:\s*false/);

  for (const route of ['', 'compatibility', 'distributions', 'desktops', 'storage', 'backup', 'docs', 'wasm32']) {
    const p = route ? path.join(WEB, 'src', 'app', route, 'page.tsx') : path.join(WEB, 'src', 'app', 'page.tsx');
    assert.ok(fs.existsSync(p), `Missing route page: ${p}`);
  }
  assert.ok(fs.existsSync(path.join(WEB, 'src', 'app', 'disk', '[...path]', 'route.ts')));
  assert.ok(fs.existsSync(path.join(WEB, 'src', 'app', 'precache-manifest.json', 'route.ts')));
  assert.ok(fs.existsSync(path.join(WEB, '.next', 'BUILD_ID')), 'Next.js production build (.next/BUILD_ID) missing');
});

test('Phase 34.8.3: Edge & Chrome production verification and Range/COOP/COEP evidence passed', () => {
  const verifyPath = path.join(ROOT, 'docs', 'phase34-8', 'visual-regression', 'nextjs-verification.json');
  assert.ok(fs.existsSync(verifyPath), 'nextjs-verification.json missing');
  const report = JSON.parse(fs.readFileSync(verifyPath, 'utf8'));

  for (const browser of ['edge', 'chrome']) {
    const b = report[browser];
    assert.equal(b.errors.length, 0, `${browser} reported runtime/hydration errors`);
    assert.equal(b.guestVerified, true, `${browser} guest Linux execution not verified`);
    assert.equal(b.caps.crossOriginIsolated, true);
    assert.equal(b.caps.sharedArrayBuffer, true);
    assert.equal(b.caps.swRegistered, true);
    assert.equal(b.routeResults.length, 8);
    assert.ok(b.routeResults.every((r) => r.status === 200 && r.hasRvHost && r.matchedExpected));
  }

  assert.equal(report.httpHeaders.coop, 'same-origin');
  assert.equal(report.httpHeaders.coep, 'require-corp');
  assert.equal(report.httpHeaders.wasmStatus, 200);
  assert.equal(report.httpHeaders.wasmContentType, 'application/wasm');
  assert.equal(report.diskRangeCheck.status, 206);
  assert.equal(report.diskRangeCheck.acceptRanges, 'bytes');
});
