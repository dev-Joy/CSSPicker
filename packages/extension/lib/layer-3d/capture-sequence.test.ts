import { describe, expect, it, vi } from 'vitest';
import {
  RECAPTURE_DEBOUNCE_MS,
  createRecaptureScheduler,
  isDirtyByRect,
  runCaptureSequence,
} from './capture-sequence';

const rect = (x: number, width = 10) => ({ x, y: 0, width, height: 10 });

describe('runCaptureSequence (AC-09)', () => {
  it('runs hide → nextFrame → capture → restore exactly once', async () => {
    const events: string[] = [];
    const result = await runCaptureSequence({
      hide: () => {
        events.push('hide');
      },
      nextFrame: () => {
        events.push('frame');
      },
      requestCapture: () => {
        events.push('capture');
        return 'data:image/png;base64,AAA';
      },
      restore: () => {
        events.push('restore');
      },
    });

    expect(events).toEqual(['hide', 'frame', 'capture', 'restore']);
    expect(result).toEqual({ dataUrl: 'data:image/png;base64,AAA', fallback: 'none' });
  });

  it('falls back to grid pattern without a data URL when capture fails (E-16)', async () => {
    const restore = vi.fn();
    const result = await runCaptureSequence({
      hide: vi.fn(),
      nextFrame: vi.fn(),
      requestCapture: () => null,
      restore,
    });
    expect(result).toEqual({ fallback: 'grid-pattern', error: 'capture-failed' });
    expect('dataUrl' in result).toBe(false);
    expect(restore).toHaveBeenCalledTimes(1);
  });

  it('classifies SW capture codes for the detached window banners (INT-20261206-005147)', async () => {
    const run = (code: string) =>
      runCaptureSequence({
        hide: vi.fn(),
        nextFrame: vi.fn(),
        requestCapture: () => {
          throw new Error(code);
        },
        restore: vi.fn(),
      });
    expect(await run('TARGET_TAB_NOT_ACTIVE')).toEqual({
      fallback: 'grid-pattern',
      error: 'target-tab-not-active',
    });
    expect(await run('ACTIVE_TAB_PERMISSION_EXPIRED')).toEqual({
      fallback: 'grid-pattern',
      error: 'permission-expired',
    });
  });

  it('restores even when hide/capture throw, and classifies quota failures', async () => {
    const restore = vi.fn();
    const capture = vi.fn(() => {
      throw new Error('MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota exceeded');
    });
    const result = await runCaptureSequence({
      hide: vi.fn(),
      nextFrame: vi.fn(),
      requestCapture: capture,
      restore,
    });
    expect(result.fallback).toBe('grid-pattern');
    expect(result.error).toBe('quota');
    expect(restore).toHaveBeenCalledTimes(1);

    const hideFails = await runCaptureSequence({
      hide: () => {
        throw new Error('hide failed');
      },
      nextFrame: vi.fn(),
      requestCapture: vi.fn(() => 'data:x'),
      restore,
    });
    expect(hideFails).toEqual({ fallback: 'grid-pattern', error: 'capture-failed' });
    expect(restore).toHaveBeenCalledTimes(2);
  });

  it('keeps a successful capture even if restore throws', async () => {
    const result = await runCaptureSequence({
      hide: vi.fn(),
      nextFrame: vi.fn(),
      requestCapture: async () => 'data:ok',
      restore: () => {
        throw new Error('restore failed');
      },
    });
    expect(result).toEqual({ dataUrl: 'data:ok', fallback: 'none' });
  });

  it('classifies unsupported pages', async () => {
    const result = await runCaptureSequence({
      hide: vi.fn(),
      nextFrame: vi.fn(),
      requestCapture: () => {
        throw new Error('cannot capture chrome:// pages');
      },
      restore: vi.fn(),
    });
    expect(result.error).toBe('unsupported');
  });

  it('keeps the raw failure message as errorDetail except for SW codes (INT-20261209-165953 FR-01)', async () => {
    const run = (message: string) =>
      runCaptureSequence({
        hide: vi.fn(),
        nextFrame: vi.fn(),
        requestCapture: () => {
          throw new Error(message);
        },
        restore: vi.fn(),
      });

    const quota = await run(
      'This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.',
    );
    expect(quota).toEqual({
      fallback: 'grid-pattern',
      error: 'quota',
      errorDetail: 'This request exceeds the MAX_CAPTURE_VISIBLE_TAB_CALLS_PER_SECOND quota.',
    });

    const long = await run('x'.repeat(200));
    expect(long.error).toBe('capture-failed');
    expect(long.errorDetail).toBe('x'.repeat(160));

    for (const code of ['TARGET_TAB_NOT_ACTIVE', 'ACTIVE_TAB_PERMISSION_EXPIRED']) {
      expect('errorDetail' in (await run(code))).toBe(false);
    }
    expect('errorDetail' in (await run(''))).toBe(false);
  });
});

describe('isDirtyByRect', () => {
  it('ignores changes within ±2px and detects larger ones', () => {
    expect(isDirtyByRect(rect(0), rect(2))).toBe(false);
    expect(isDirtyByRect(rect(0), rect(2.5))).toBe(true);
    expect(isDirtyByRect(rect(0, 10), rect(0, 12))).toBe(false);
    expect(isDirtyByRect(rect(0, 10), rect(0, 13))).toBe(true);
    expect(isDirtyByRect(null, rect(0))).toBe(true);
    expect(isDirtyByRect(rect(0), null)).toBe(true);
    expect(isDirtyByRect(null, null)).toBe(false);
  });
});

describe('createRecaptureScheduler', () => {
  it('debounces consecutive requests and runs the last task once (500ms)', () => {
    let scheduled: (() => void) | null = null;
    const schedule = vi.fn((callback: () => void, _delayMs: number) => {
      scheduled = callback;
      return 1;
    });
    const cancel = vi.fn();
    const scheduler = createRecaptureScheduler({ schedule, cancel });

    const first = vi.fn();
    const last = vi.fn();
    scheduler.request(first);
    scheduler.request(last);
    expect(schedule).toHaveBeenCalledTimes(1);
    expect(schedule.mock.calls[0]?.[1]).toBe(RECAPTURE_DEBOUNCE_MS);
    expect(scheduler.isPending()).toBe(true);

    (scheduled as (() => void) | null)?.();
    expect(first).not.toHaveBeenCalled();
    expect(last).toHaveBeenCalledTimes(1);
    expect(scheduler.isPending()).toBe(false);
  });

  it('cancel drops the pending task', () => {
    const schedule = vi.fn(() => 7);
    const cancel = vi.fn();
    const scheduler = createRecaptureScheduler({ schedule, cancel });
    const task = vi.fn();
    scheduler.request(task);
    scheduler.cancel();
    expect(cancel).toHaveBeenCalledWith(7);
    expect(scheduler.isPending()).toBe(false);
    scheduler.flush();
    expect(task).not.toHaveBeenCalled();
  });
});
