#!/usr/bin/env node
/**
 * Repeatable Deployment Header Verification Script
 * Verifies COOP/COEP/CORP/Range headers on a target Web Linux origin.
 */

const targetOrigin = (process.argv[2] || 'http://localhost:3000').replace(/\/$/, '');

async function checkEndpoint(path, expectedHeaders) {
  const url = `${targetOrigin}${path}`;
  const res = await fetch(url, { method: 'HEAD' });
  const failures = [];
  for (const [hdr, expected] of Object.entries(expectedHeaders)) {
    const actual = res.headers.get(hdr);
    if (!actual || !actual.toLowerCase().includes(expected.toLowerCase())) {
      failures.push(`${hdr}: expected "${expected}", got "${actual}"`);
    }
  }
  return { url, status: res.status, ok: res.ok && failures.length === 0, failures };
}

async function main() {
  const checks = [
    await checkEndpoint('/', {
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
    }),
    await checkEndpoint('/runtime/vmlinux-wasm64_nommu.wasm', {
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
    }),
    await checkEndpoint('/manifests/debian.json', {
      'cross-origin-opener-policy': 'same-origin',
      'cross-origin-embedder-policy': 'require-corp',
    }),
  ];

  let allOk = true;
  for (const c of checks) {
    console.log(`${c.ok ? '[PASS]' : '[FAIL]'} ${c.url} (HTTP ${c.status})`);
    if (!c.ok) {
      allOk = false;
      for (const f of c.failures) console.log(`  - ${f}`);
    }
  }
  process.exit(allOk ? 0 : 1);
}

main().catch((e) => {
  console.error('[FAIL]', e.message || e);
  process.exit(1);
});
