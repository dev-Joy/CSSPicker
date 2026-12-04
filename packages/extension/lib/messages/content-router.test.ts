import { describe, expect, it, vi } from 'vitest';
import { createContentRouter } from './content-router';

describe('content router', () => {
  it('dispatches registered handlers and reports handled', () => {
    const handler = vi.fn();
    const router = createContentRouter();
    router.register('DEMO', handler);

    expect(router.dispatch({ type: 'DEMO', payload: { value: 1 } })).toBe(true);
    expect(handler).toHaveBeenCalledWith({ value: 1 });
  });

  it('returns false for unknown or malformed messages', () => {
    const router = createContentRouter();
    expect(router.dispatch({ type: 'UNKNOWN', payload: null })).toBe(false);
    expect(router.dispatch(null)).toBe(false);
    expect(router.dispatch({ payload: null })).toBe(false);
  });

  it('supports unregistering and isolates handler failures', () => {
    const router = createContentRouter();
    const dispose = router.register('DEMO', () => {
      throw new Error('boom');
    });
    expect(() => router.dispatch({ type: 'DEMO', payload: null })).not.toThrow();
    dispose();
    expect(router.dispatch({ type: 'DEMO', payload: null })).toBe(false);
  });

  it('accepts initial handler maps', () => {
    const handler = vi.fn();
    const router = createContentRouter({ DEMO: handler });
    expect(router.dispatch({ type: 'DEMO', payload: 'x' })).toBe(true);
    expect(handler).toHaveBeenCalledWith('x');
  });
});
