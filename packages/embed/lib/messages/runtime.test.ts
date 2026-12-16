import { describe, expect, it } from 'vitest';
import { withTimeout, type TimerApi } from './runtime';

const createManualTimers = (): { readonly timers: TimerApi; fire(): void } => {
  let callback: (() => void) | null = null;
  return {
    timers: {
      setTimeout: (next) => {
        callback = next;
        return 1;
      },
      clearTimeout: () => {
        callback = null;
      },
    },
    fire() {
      callback?.();
    },
  };
};

describe('withTimeout', () => {
  it('returns the resolved value when the task settles first', async () => {
    const outcome = await withTimeout(Promise.resolve(42), 1000);
    expect(outcome).toEqual({ ok: true, value: 42 });
  });

  it('normalizes errors without leaking the error message', async () => {
    const outcome = await withTimeout(Promise.reject(new Error('token=super-secret')), 1000);
    expect(outcome).toEqual({ ok: false, reason: 'error' });
    expect(JSON.stringify(outcome)).not.toContain('super-secret');
  });

  it('reports timeout when no response arrives', async () => {
    const manual = createManualTimers();
    const pending = withTimeout(new Promise<never>(() => undefined), 50, manual.timers);
    manual.fire();
    expect(await pending).toEqual({ ok: false, reason: 'timeout' });
  });
});
