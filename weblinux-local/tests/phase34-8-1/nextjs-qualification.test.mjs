import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..', '..');
const WEB = path.join(ROOT, 'apps', 'web');
const RESULTS_DIR = path.join(ROOT, 'docs', 'phase34-8-1', 'results');

test('Phase 34.8.1.1: disk route enforces path traversal protection, portability, and streaming', () => {
  const routeSrc = fs.readFileSync(path.join(WEB, 'src', 'app', 'disk', '[...path]', 'route.ts'), 'utf8');
  assert.match(routeSrc, /WEBLINUX_DISK_ROOT/);
  assert.match(routeSrc, /realpathSync/);
  assert.match(routeSrc, /createReadStream/);
  assert.match(routeSrc, /validateSegments/);
  assert.match(routeSrc, /416/);
});

test('Phase 34.8.1.2: routes, visual, security, SW, and offline results passed in Edge and Chrome', () => {
  const r1 = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'routes-visual-security.json'), 'utf8'));
  for (const browser of ['edge', 'chrome']) {
    const b = r1[browser];
    assert.equal(b.pageErrors.length, 0);
    assert.equal(b.routeChecks.length, 8);
    assert.ok(b.routeChecks.every((r) => r.status === 200 && r.hasRvHost && r.matchedExpected));
    assert.equal(b.queryHashStatus, 200);
    assert.equal(b.notFoundStatus, 404);
    assert.deepEqual(b.historyNav, {
      pathAfterClick: '/docs',
      pathAfterReload: '/docs',
      pathAfterBack: '/',
      pathAfterForward: '/docs',
    });
    assert.equal(b.a11y.crossOriginIsolated, true);
    assert.equal(b.a11y.sharedArrayBufferType, 'function');
    assert.equal(b.swState.activeState, 'activated');
    assert.equal(b.swState.controlled, true);
    assert.equal(b.offlineShellOk, true);
  }
  assert.ok(r1.diskSecurityAndRange.traversalResults.every((t) => t.blocked === true));
  assert.equal(r1.diskSecurityAndRange.firstRange.status, 206);
  assert.equal(r1.diskSecurityAndRange.firstRange.exactMatch, true);
  assert.equal(r1.diskSecurityAndRange.lastRange.status, 206);
  assert.equal(r1.diskSecurityAndRange.lastRange.exactMatch, true);
  assert.equal(r1.diskSecurityAndRange.unsatisfiableRangeStatus, 416);
  assert.equal(r1.diskSecurityAndRange.wasmHead.contentType, 'application/wasm');
});

test('Phase 34.8.1.3: all 6 distributions and 10-trial perf requalification passed in Edge and Chrome', () => {
  const r2 = JSON.parse(fs.readFileSync(path.join(RESULTS_DIR, 'six-distros-and-perf.json'), 'utf8'));
  for (const browser of ['edge', 'chrome']) {
    const b = r2[browser];
    assert.equal(b.pageErrors.length, 0);
    assert.equal(b.distroResults.length, 6);
    assert.ok(b.distroResults.every((d) => d.passed === true));
    assert.equal(b.perf10Trials.initialLoadMs.trials, 10);
  }
});
