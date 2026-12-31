import { describe, expect, it } from 'vitest';
import {
  FLOATING_POSITION_STORAGE_KEY,
  FLOATING_VIEWPORT_MARGIN_PX,
  clampFloatingPosition,
  clearFloatingPosition,
  loadFloatingPosition,
  saveFloatingPosition,
  type FloatingPositionStorageLike,
} from './floating-position';

const createMemoryStorage = (): FloatingPositionStorageLike & {
  readonly store: Map<string, string>;
} => {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
};

const createThrowingStorage = (): FloatingPositionStorageLike => ({
  getItem: () => {
    throw new Error('storage disabled');
  },
  setItem: () => {
    throw new Error('storage disabled');
  },
  removeItem: () => {
    throw new Error('storage disabled');
  },
});

describe('clampFloatingPosition', () => {
  const panel = { width: 400, height: 300 };
  const viewport = { width: 1280, height: 800 };

  it('keeps an in-bounds position unchanged', () => {
    expect(clampFloatingPosition({ x: 120, y: 80 }, panel, viewport)).toEqual({ x: 120, y: 80 });
  });

  it('clamps negative coordinates to the viewport margin', () => {
    expect(clampFloatingPosition({ x: -50, y: -20 }, panel, viewport)).toEqual({
      x: FLOATING_VIEWPORT_MARGIN_PX,
      y: FLOATING_VIEWPORT_MARGIN_PX,
    });
  });

  it('clamps bottom-right overflow inside the viewport margin', () => {
    expect(clampFloatingPosition({ x: 2000, y: 1200 }, panel, viewport)).toEqual({
      x: viewport.width - panel.width - FLOATING_VIEWPORT_MARGIN_PX,
      y: viewport.height - panel.height - FLOATING_VIEWPORT_MARGIN_PX,
    });
  });

  it('pins to margin when the viewport is narrower or shorter than the panel', () => {
    expect(
      clampFloatingPosition({ x: 500, y: 400 }, { width: 420, height: 500 }, { width: 320, height: 400 }),
    ).toEqual({
      x: FLOATING_VIEWPORT_MARGIN_PX,
      y: FLOATING_VIEWPORT_MARGIN_PX,
    });
  });

  it('supports a custom margin', () => {
    expect(clampFloatingPosition({ x: 0, y: 1000 }, panel, viewport, 16)).toEqual({
      x: 16,
      y: viewport.height - panel.height - 16,
    });
  });
});

describe('floating position storage helpers', () => {
  it('saves rounded coordinates, loads them back, and clears the key', () => {
    const storage = createMemoryStorage();
    saveFloatingPosition({ x: 123.6, y: 45.2 }, storage);

    expect(storage.store.get(FLOATING_POSITION_STORAGE_KEY)).toBe('{"x":124,"y":45}');
    expect(loadFloatingPosition(storage)).toEqual({ x: 124, y: 45 });

    clearFloatingPosition(storage);
    expect(storage.store.has(FLOATING_POSITION_STORAGE_KEY)).toBe(false);
    expect(loadFloatingPosition(storage)).toBeNull();
  });

  it('returns null when the key is missing or storage is null', () => {
    const storage = createMemoryStorage();
    expect(loadFloatingPosition(storage)).toBeNull();
    expect(loadFloatingPosition(null)).toBeNull();
  });

  it.each([
    ['corrupt JSON', '{bad'],
    ['null literal', 'null'],
    ['array', '[10, 20]'],
    ['primitive', '42'],
    ['non-numeric fields', '{"x":"10","y":20}'],
    ['missing y', '{"x":10}'],
    ['null field', '{"x":10,"y":null}'],
  ])('returns null for invalid persisted value (%s)', (_label, raw) => {
    const storage = createMemoryStorage();
    storage.store.set(FLOATING_POSITION_STORAGE_KEY, raw);
    expect(loadFloatingPosition(storage)).toBeNull();
  });

  it('ignores non-finite values when saving', () => {
    const storage = createMemoryStorage();
    saveFloatingPosition({ x: Number.NaN, y: 10 }, storage);
    saveFloatingPosition({ x: 10, y: Number.POSITIVE_INFINITY }, storage);
    expect(storage.store.has(FLOATING_POSITION_STORAGE_KEY)).toBe(false);
  });

  it('swallows storage errors safely on load, save, and clear', () => {
    const storage = createThrowingStorage();
    expect(() => saveFloatingPosition({ x: 50, y: 60 }, storage)).not.toThrow();
    expect(loadFloatingPosition(storage)).toBeNull();
    expect(() => clearFloatingPosition(storage)).not.toThrow();
  });
});
