import { describe, expect, it } from 'vitest';
import { BOOTSTRAP_TOKEN_TTL_MS } from '@csspicker/shared';
import { createBootstrapTokenStore } from './bootstrap-tokens.js';

const deterministicTokens = (): (() => string) => {
  let count = 0;
  return () => `bootstrap-token-${String((count += 1)).padStart(4, '0')}`;
};

describe('createBootstrapTokenStore', () => {
  it('issues a normalized Origin-bound token with TTL expiry', () => {
    const now = 1_700_000_000_000;
    const store = createBootstrapTokenStore({ now: () => now, randomToken: deterministicTokens() });
    const issued = store.issue('http://localhost:5173');
    expect(issued.token).toBe('bootstrap-token-0001');
    expect(issued.token.length).toBeGreaterThanOrEqual(16);
    expect(issued.originKey).toBe('http://127.0.0.1:5173');
    expect(issued.expiresAt).toBe(new Date(now + BOOTSTRAP_TOKEN_TTL_MS).toISOString());
    expect(store.size()).toBe(1);
    expect(store.verify(issued.token, 'http://127.0.0.1:5173')).toBe(true);
    expect(store.verify(issued.token, 'http://localhost:5173')).toBe(true);
  });

  it('binds a token to its normalized Origin', () => {
    const now = 1_700_000_000_000;
    const store = createBootstrapTokenStore({ now: () => now, randomToken: deterministicTokens() });
    const issued = store.issue('http://localhost:5173');
    expect(store.verify(issued.token, 'http://localhost:3000')).toBe(false);
    expect(store.verify(issued.token, 'https://evil.example')).toBe(false);
    expect(store.verify('wrong-token-000000000', 'http://localhost:5173')).toBe(false);
    expect(store.verify(undefined, 'http://localhost:5173')).toBe(false);
    expect(store.verify(issued.token, 'chrome-extension://' + 'a'.repeat(32))).toBe(false);
  });

  it('expires tokens after the TTL and sweeps them', () => {
    let now = 1_000;
    const store = createBootstrapTokenStore({
      now: () => now,
      ttlMs: 1_000,
      randomToken: deterministicTokens(),
    });
    const issued = store.issue('http://localhost:5173');
    now = 1_999;
    expect(store.verify(issued.token, 'http://localhost:5173')).toBe(true);
    store.sweep();
    expect(store.size()).toBe(1);
    now = 2_000;
    expect(store.verify(issued.token, 'http://localhost:5173')).toBe(false);
    expect(store.size()).toBe(0);
  });

  it('evicts the oldest entry when maxEntries is reached', () => {
    const store = createBootstrapTokenStore({
      now: () => 1_000,
      maxEntries: 2,
      randomToken: deterministicTokens(),
    });
    const first = store.issue('http://localhost:5173');
    const second = store.issue('http://localhost:5173');
    const third = store.issue('http://localhost:5173');
    expect(store.size()).toBe(2);
    expect(store.verify(first.token, 'http://localhost:5173')).toBe(false);
    expect(store.verify(second.token, 'http://localhost:5173')).toBe(true);
    expect(store.verify(third.token, 'http://localhost:5173')).toBe(true);
  });

  it('throws TypeError for a non-http(s) or unparsable Origin', () => {
    const store = createBootstrapTokenStore({ randomToken: deterministicTokens() });
    for (const origin of ['', 'not a url', 'null', 'chrome-extension://' + 'a'.repeat(32)]) {
      expect(() => store.issue(origin)).toThrow(TypeError);
    }
  });
});
