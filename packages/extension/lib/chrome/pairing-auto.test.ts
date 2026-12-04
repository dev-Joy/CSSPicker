import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPairingAutoWatch, type PairingAutoStatus } from './pairing-auto';

afterEach(() => {
  vi.useRealTimers();
});

const harness = (): {
  statuses: PairingAutoStatus[];
  watch: ReturnType<typeof createPairingAutoWatch>;
} => {
  const statuses: PairingAutoStatus[] = [];
  const watch = createPairingAutoWatch({
    timeoutMs: 60_000,
    onStatus: (status) => statuses.push(status),
  });
  return { statuses, watch };
};

describe('pairing auto watch (E-23)', () => {
  it('moves waiting → failed after the 60s pair-code TTL', () => {
    vi.useFakeTimers();
    const { statuses, watch } = harness();

    watch.start();
    expect(watch.status()).toBe('waiting');
    vi.advanceTimersByTime(59_999);
    expect(watch.status()).toBe('waiting');
    vi.advanceTimersByTime(1);
    expect(watch.status()).toBe('failed');
    expect(statuses).toEqual(['failed']);

    watch.dispose();
  });

  it('succeeds before the timeout and cancels the failure timer', () => {
    vi.useFakeTimers();
    const { statuses, watch } = harness();

    watch.start();
    watch.succeed();
    expect(watch.status()).toBe('success');
    vi.advanceTimersByTime(120_000);
    expect(watch.status()).toBe('success');
    expect(statuses).toEqual(['success']);

    watch.dispose();
  });

  it('reset() returns to waiting and clears the pending timer', () => {
    vi.useFakeTimers();
    const { watch } = harness();

    watch.start();
    watch.reset();
    expect(watch.status()).toBe('waiting');
    vi.advanceTimersByTime(120_000);
    expect(watch.status()).toBe('waiting');

    watch.dispose();
  });
});
