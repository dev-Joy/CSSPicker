import { describe, expect, it } from 'vitest';
import { PAIR_CODE_TTL_MS } from '@csspicker/shared';
import { createPairCodeStore } from './pair-code.js';

describe('createPairCodeStore (§6.4.3 · AC-04)', () => {
  const setup = (ttlMs: number = PAIR_CODE_TTL_MS) => {
    let clock = 1_700_000_000_000;
    let counter = 0;
    const store = createPairCodeStore({
      now: () => clock,
      ttlMs,
      random: () => `code-${(counter += 1)}`,
    });
    return {
      store,
      advance: (ms: number) => {
        clock += ms;
      },
    };
  };

  it('issues a single active code with a 60s expiry and allows exactly one consume', () => {
    const { store } = setup();
    const issued = store.issue();
    expect(issued.code).toBe('code-1');
    expect(new Date(issued.expiresAt).getTime()).toBe(1_700_000_000_000 + 60_000);
    expect(store.consume('code-1')).toBe(true);
    expect(store.consume('code-1')).toBe(false);
  });

  it('invalidates the previous code when a new one is issued (only one active)', () => {
    const { store } = setup();
    store.issue();
    const second = store.issue();
    expect(store.consume('code-1')).toBe(false);
    expect(store.consume(second.code)).toBe(true);
  });

  it('rejects expired and mismatched codes', () => {
    const { store, advance } = setup(60_000);
    const issued = store.issue();
    expect(store.consume('nope')).toBe(false);
    advance(59_999);
    expect(store.consume(issued.code)).toBe(true);

    const next = store.issue();
    advance(60_000);
    expect(store.consume(next.code)).toBe(false);
    // 만료 후에도 같은 코드는 재소비되지 않는다.
    expect(store.consume(next.code)).toBe(false);
  });

  it('rejects when no code was issued, and accepts an injected now for the clock', () => {
    const { store } = setup(1_000);
    expect(store.consume('anything')).toBe(false);
    const issued = store.issue();
    expect(store.consume(issued.code, 1_700_000_000_000 + 999)).toBe(true);
  });
});
