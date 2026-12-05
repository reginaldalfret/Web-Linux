import test from 'node:test';
import assert from 'node:assert/strict';
import { validateRelayConfig } from '../../runtime/network/relayConfig.ts';

test('Phase 1.1: networking disabled by default', () => {
  const res = validateRelayConfig({ enableNetworking: false, networkRelayUri: 'wss://relay.example.com' });
  assert.equal(res.allowed, false);
  assert.equal(res.uri, null);
});

test('Phase 1.2: missing relay configuration rejected without localhost fallback', () => {
  const res = validateRelayConfig({ enableNetworking: true, networkRelayUri: '' });
  assert.equal(res.allowed, false);
  assert.equal(res.uri, null);
  const res2 = validateRelayConfig({ enableNetworking: true });
  assert.equal(res2.allowed, false);
  assert.equal(res2.uri, null);
});

test('Phase 1.3: invalid relay URL rejected', () => {
  for (const bad of ['not-a-url', 'http://relay.example.com', 'https://relay.example.com', 'javascript:alert(1)']) {
    const res = validateRelayConfig({ enableNetworking: true, networkRelayUri: bad });
    assert.equal(res.allowed, false, `Expected ${bad} to be rejected`);
    assert.equal(res.uri, null);
  }
});

test('Phase 1.4: insecure remote ws:// production relay rejected', () => {
  const res = validateRelayConfig({ enableNetworking: true, networkRelayUri: 'ws://relay.weblinux.dev/ws' });
  assert.equal(res.allowed, false);
  assert.equal(res.uri, null);
  assert.match(res.reason, /wss:\/\//i);
});

test('Phase 1.5: remote secure wss:// relay permitted', () => {
  const res = validateRelayConfig({ enableNetworking: true, networkRelayUri: 'wss://relay.weblinux.dev/ws' });
  assert.equal(res.allowed, true);
  assert.equal(res.uri, 'wss://relay.weblinux.dev/ws');
  assert.equal(res.isLoopback, false);
});

test('Phase 1.6: loopback relay rejected unless allowLocalLoopback is explicitly enabled', () => {
  for (const localUrl of ['ws://127.0.0.1:8081', 'ws://localhost:8081', 'ws://[::1]:8081']) {
    const denied = validateRelayConfig({ enableNetworking: true, networkRelayUri: localUrl, allowLocalLoopback: false });
    assert.equal(denied.allowed, false, `Expected ${localUrl} without opt-in to be rejected`);
    const allowed = validateRelayConfig({ enableNetworking: true, networkRelayUri: localUrl, allowLocalLoopback: true });
    assert.equal(allowed.allowed, true, `Expected ${localUrl} with explicit opt-in to be allowed`);
    assert.equal(allowed.isLoopback, true);
  }
});

test('Phase 1.7: embedded credentials in relay URL rejected', () => {
  const res = validateRelayConfig({ enableNetworking: true, networkRelayUri: 'wss://user:pass@relay.example.com/ws' });
  assert.equal(res.allowed, false);
});
