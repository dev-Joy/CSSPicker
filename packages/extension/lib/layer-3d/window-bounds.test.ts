import { describe, expect, it } from 'vitest';
import { createMemoryStorage } from '../testing/memory-storage';
import {
  DEFAULT_WINDOW_SIZE,
  DETACHED_3D_WINDOW_BOUNDS_KEY,
  MIN_WINDOW_SIZE,
  clampWindowBounds,
  loadWindowBounds,
  parseWindowBounds,
  restoreWindowBounds,
  saveWindowBounds,
} from './window-bounds';

const workArea = { left: 0, top: 0, width: 1920, height: 1080 };

describe('clampWindowBounds (FR-07·E-06)', () => {
  it('keeps valid bounds inside the work area', () => {
    expect(clampWindowBounds({ left: 100, top: 80, width: 900, height: 700 }, workArea)).toEqual({
      left: 100,
      top: 80,
      width: 900,
      height: 700,
    });
  });

  it('pulls off-screen coordinates back into the work area', () => {
    expect(clampWindowBounds({ left: 5000, top: -900, width: 900, height: 700 }, workArea)).toEqual(
      { left: 1020, top: 0, width: 900, height: 700 },
    );
  });

  it('falls back to the default size centered for missing, negative, NaN or huge values', () => {
    const centered = {
      left: (1920 - DEFAULT_WINDOW_SIZE.width) / 2,
      top: (1080 - DEFAULT_WINDOW_SIZE.height) / 2,
      width: DEFAULT_WINDOW_SIZE.width,
      height: DEFAULT_WINDOW_SIZE.height,
    };
    expect(clampWindowBounds(null, workArea)).toEqual(centered);
    expect(clampWindowBounds(undefined, workArea)).toEqual(centered);
    expect(clampWindowBounds({ left: 0, top: 0, width: -10, height: 700 }, workArea)).toEqual(
      centered,
    );
    expect(
      clampWindowBounds({ left: 0, top: 0, width: Number.NaN, height: 700 }, workArea),
    ).toEqual(centered);
    expect(clampWindowBounds({ left: 1e9, top: 0, width: 900, height: 700 }, workArea)).toEqual({
      left: (1920 - 900) / 2,
      top: (1080 - 700) / 2,
      width: 900,
      height: 700,
    });
  });

  it('enforces the minimum size and shrinks bounds larger than the work area', () => {
    expect(clampWindowBounds({ left: 10, top: 10, width: 100, height: 100 }, workArea)).toEqual({
      left: 10,
      top: 10,
      width: MIN_WINDOW_SIZE.width,
      height: MIN_WINDOW_SIZE.height,
    });
    expect(
      clampWindowBounds(
        { left: 0, top: 0, width: 3000, height: 2000 },
        {
          left: -1280,
          top: 0,
          width: 1280,
          height: 800,
        },
      ),
    ).toEqual({ left: -1280, top: 0, width: 1280, height: 800 });
  });

  it('uses a fallback work area when the given one is invalid', () => {
    const result = clampWindowBounds(null, { left: 0, top: 0, width: 0, height: Number.NaN });
    expect(result.width).toBe(DEFAULT_WINDOW_SIZE.width);
    expect(result.height).toBe(DEFAULT_WINDOW_SIZE.height);
  });
});

describe('restoreWindowBounds (FR-03·E-03)', () => {
  const multiMonitorWorkArea = { left: 0, top: 0, width: 1440, height: 900 };

  it('keeps a valid saved position on another monitor without clamping (AC-03)', () => {
    const saved = { left: 2000, top: 100, width: 900, height: 700 };
    expect(restoreWindowBounds(saved, multiMonitorWorkArea)).toEqual(saved);
    expect(restoreWindowBounds(saved, multiMonitorWorkArea)).not.toEqual(
      clampWindowBounds(saved, multiMonitorWorkArea),
    );
  });

  it('falls back to clamping below the minimum size (E-03)', () => {
    expect(
      restoreWindowBounds({ left: 10, top: 10, width: 100, height: 100 }, multiMonitorWorkArea),
    ).toEqual({
      left: 10,
      top: 10,
      width: MIN_WINDOW_SIZE.width,
      height: MIN_WINDOW_SIZE.height,
    });
  });

  it('falls back for non-integer, NaN, oversized or non-positive values (E-02)', () => {
    const invalidBounds = [
      { left: 1.5, top: 0, width: 900, height: 700 },
      { left: Number.NaN, top: 0, width: 900, height: 700 },
      { left: 200_000, top: 0, width: 900, height: 700 },
      { left: 0, top: 0, width: -10, height: 0 },
    ];
    for (const saved of invalidBounds) {
      expect(restoreWindowBounds(saved, multiMonitorWorkArea)).toEqual(
        clampWindowBounds(saved, multiMonitorWorkArea),
      );
    }
  });

  it('falls back to the default centered layout for null and undefined (E-01)', () => {
    const centered = {
      left: (1440 - DEFAULT_WINDOW_SIZE.width) / 2,
      top: (900 - DEFAULT_WINDOW_SIZE.height) / 2,
      width: DEFAULT_WINDOW_SIZE.width,
      height: DEFAULT_WINDOW_SIZE.height,
    };
    expect(restoreWindowBounds(null, multiMonitorWorkArea)).toEqual(centered);
    expect(restoreWindowBounds(undefined, multiMonitorWorkArea)).toEqual(centered);
  });

  it('returns exactly the four bounds fields', () => {
    const savedWithExtraKeys = { left: 2000, top: 100, width: 900, height: 700, dataUrl: 'x' };
    const restored = restoreWindowBounds(savedWithExtraKeys, multiMonitorWorkArea);
    expect(Object.keys(restored).sort()).toEqual(['height', 'left', 'top', 'width']);
  });
});

describe('window bounds storage', () => {
  it('parses only the four integer fields', () => {
    expect(parseWindowBounds({ left: 1, top: 2, width: 600, height: 400, extra: 'x' })).toEqual({
      left: 1,
      top: 2,
      width: 600,
      height: 400,
    });
    expect(parseWindowBounds({ left: 1.5, top: 2, width: 600, height: 400 })).toBeNull();
    expect(parseWindowBounds({ left: 1, top: 2, width: 0, height: 400 })).toBeNull();
    expect(parseWindowBounds('nope')).toBeNull();
  });

  it('saves only left/top/width/height and loads them back', async () => {
    const { storage, data } = createMemoryStorage();
    const polluted = {
      left: 10,
      top: 20,
      width: 800,
      height: 600,
      dataUrl: 'data:image/png;base64,AAAA',
      cloneBundle: { html: '<div></div>' },
    };
    await saveWindowBounds(storage, polluted);
    const stored = data.get(DETACHED_3D_WINDOW_BOUNDS_KEY);
    expect(stored).toEqual({ left: 10, top: 20, width: 800, height: 600 });
    expect(Object.keys(stored as object).sort()).toEqual(['height', 'left', 'top', 'width']);
    expect([...data.keys()]).toEqual([DETACHED_3D_WINDOW_BOUNDS_KEY]);
    expect(await loadWindowBounds(storage)).toEqual({ left: 10, top: 20, width: 800, height: 600 });
  });

  it('ignores invalid bounds on save and corrupted values on load', async () => {
    const { storage, data } = createMemoryStorage({
      [DETACHED_3D_WINDOW_BOUNDS_KEY]: { left: 'x', top: 0, width: 1, height: 1 },
    });
    expect(await loadWindowBounds(storage)).toBeNull();
    await saveWindowBounds(storage, { left: 0, top: 0, width: -1, height: 10 });
    expect(data.get(DETACHED_3D_WINDOW_BOUNDS_KEY)).toEqual({
      left: 'x',
      top: 0,
      width: 1,
      height: 1,
    });
  });
});
