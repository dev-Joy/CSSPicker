import { afterEach, describe, expect, it, vi } from 'vitest';
import type { VerifyEntry } from './verify-applied';
import { loadRecords, saveRecords, VERIFY_STORAGE_KEY } from './verify-storage';

const NOW = 10_000_000;
const HOUR = 60 * 60 * 1000;

const entry = (id: string, sentAt = NOW): VerifyEntry => ({
  id,
  sentAt,
  path: '/',
  selectors: ['#cta'],
  expected: [{ property: 'color', value: 'red' }],
  state: 'default',
});

afterEach(() => {
  vi.restoreAllMocks();
  sessionStorage.clear();
});

describe('verify storage', () => {
  it('round-trips records and clears the key when nothing is left', () => {
    saveRecords(document, [entry('a')], NOW);
    expect(loadRecords(document, NOW)).toEqual([entry('a')]);
    saveRecords(document, [], NOW);
    expect(sessionStorage.getItem(VERIFY_STORAGE_KEY)).toBeNull();
  });

  it('keeps the newest 50 and drops records older than an hour', () => {
    saveRecords(
      document,
      Array.from({ length: 60 }, (_, index) => entry(`e${index}`)),
      NOW,
    );
    const ids = loadRecords(document, NOW).map(({ id }) => id);
    expect(ids).toHaveLength(50);
    expect(ids[0]).toBe('e10');

    saveRecords(document, [entry('old', NOW - HOUR), entry('new')], NOW);
    expect(loadRecords(document, NOW).map(({ id }) => id)).toEqual(['new']);
    expect(loadRecords(document, NOW + HOUR)).toEqual([]);
  });

  it('writes only the allowed fields', () => {
    const extra = {
      ...entry('a'),
      token: 'secret-token',
      note: 'secret-note',
      styleRequest: 'secret-sentence',
      target: { target: { scope: 'instance' as const } },
    };
    saveRecords(document, [extra], NOW);
    const raw = sessionStorage.getItem(VERIFY_STORAGE_KEY) ?? '';
    expect(raw).not.toContain('secret');
    expect(Object.keys(JSON.parse(raw)[0]).toSorted()).toEqual(
      ['expected', 'id', 'path', 'selectors', 'sentAt', 'state'].toSorted(),
    );
  });

  it('ignores broken data and blocked storage', () => {
    for (const raw of ['{', '{}', '[1, null, {"id":"a"}]']) {
      sessionStorage.setItem(VERIFY_STORAGE_KEY, raw);
      expect(loadRecords(document, NOW)).toEqual([]);
    }
    vi.spyOn(window, 'sessionStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    expect(loadRecords(document, NOW)).toEqual([]);
    expect(() => saveRecords(document, [entry('a')], NOW)).not.toThrow();
  });
});
