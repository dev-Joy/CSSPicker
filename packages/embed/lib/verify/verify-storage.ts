import { isRecord } from '../is-record';
import type { VerifyEntry } from './verify-applied';

// INT-20261225-011035 FR-11·FR-12·NFR-3 — 새로고침 뒤 확인할 기대값을 이 탭에만 둔다.
// 토큰·메모·요청 문장은 넣지 않는다. 저장이 막혀도 새로고침 전 확인은 동작한다.

export const VERIFY_STORAGE_KEY = '__csspicker_verify__';
const MAX_RECORDS = 50;
const MAX_AGE_MS = 60 * 60 * 1000;

const isDeclarations = (value: unknown): boolean =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry['property'] === 'string' &&
      typeof entry['value'] === 'string',
  );

const isEntry = (value: unknown): value is VerifyEntry =>
  isRecord(value) &&
  typeof value['id'] === 'string' &&
  typeof value['sentAt'] === 'number' &&
  typeof value['path'] === 'string' &&
  typeof value['state'] === 'string' &&
  Array.isArray(value['selectors']) &&
  isDeclarations(value['expected']) &&
  (value['parentExpected'] === undefined || isDeclarations(value['parentExpected']));

const recent = (entries: readonly VerifyEntry[], now: number): VerifyEntry[] =>
  entries.filter(({ sentAt }) => now - sentAt < MAX_AGE_MS).slice(-MAX_RECORDS);

export const loadRecords = (doc: Document, now = Date.now()): VerifyEntry[] => {
  try {
    const raw: unknown = JSON.parse(
      doc.defaultView?.sessionStorage.getItem(VERIFY_STORAGE_KEY) ?? '[]',
    );
    return Array.isArray(raw) ? recent(raw.filter(isEntry), now) : [];
  } catch {
    return [];
  }
};

export const saveRecords = (
  doc: Document,
  entries: readonly VerifyEntry[],
  now = Date.now(),
): void => {
  try {
    const storage = doc.defaultView?.sessionStorage;
    const records = recent(entries, now).map(
      ({ id, sentAt, path, selectors, expected, parentExpected, state, overridden }) => ({
        id,
        sentAt,
        path,
        selectors,
        expected,
        parentExpected,
        state,
        overridden,
      }),
    );
    if (records.length === 0) {
      storage?.removeItem(VERIFY_STORAGE_KEY);
    } else {
      storage?.setItem(VERIFY_STORAGE_KEY, JSON.stringify(records));
    }
  } catch {
    // 저장이 막힌 브라우저에서는 새로고침 뒤 확인만 못 한다.
  }
};
