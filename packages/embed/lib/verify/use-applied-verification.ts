import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import type { TimersLike } from '../daemon-client/connection';
import type { EditItem, SendPair } from '../edit-store/types';
import {
  measureEntry,
  VERIFY_DELAYS_MS,
  verifyEntryOf,
  type VerifyEntry,
  type VerifyResult,
} from './verify-applied';
import { loadRecords, saveRecords } from './verify-storage';

// INT-20261225-011035 — 반영 완료된 항목의 화면 값을 확인한다. 읽기만 하고 다시 전송하지 않는다.

export type VerifySummaryCounts = {
  /** 확인 중인 항목이 없다. */
  readonly done: boolean;
  readonly total: number;
  readonly matched: number;
  readonly unknown: number;
};

export type RestoredResult = {
  readonly id: string;
  readonly selector: string;
  readonly result: VerifyResult;
};

type Row = VerifyEntry & {
  /** 새로고침 전에 보낸 항목. 큐에 행이 없다. */
  readonly restored: boolean;
  readonly stored: boolean;
  readonly result?: VerifyResult;
};

type Options = {
  readonly items: readonly EditItem[];
  readonly doc: Document;
  /** 패널 안의 요소. 임시 요소를 둘 Shadow root 를 찾는다. */
  readonly anchorRef: RefObject<Element | null>;
  readonly timers: TimersLike;
};

const isSameTarget = (a: VerifyEntry, b: VerifyEntry): boolean =>
  a.path === b.path &&
  a.state === b.state &&
  a.selectors.length > 0 &&
  a.selectors.at(-1) === b.selectors.at(-1);

const createActions = (
  { doc, anchorRef, timers }: Omit<Options, 'items'>,
  rowsRef: RefObject<readonly Row[]>,
  setRows: (rows: readonly Row[]) => void,
) => {
  const handles = new Map<string, unknown>();
  const find = (id: string): Row | undefined => rowsRef.current.find((row) => row.id === id);
  const isHere = (row: Row): boolean => row.path === doc.location.pathname;

  const commit = (rows: readonly Row[]): void => {
    rowsRef.current = rows;
    saveRecords(
      doc,
      rows.filter((row) => row.stored),
    );
    setRows(rows);
  };

  const cancel = (id: string): void => {
    timers.clearTimeout(handles.get(id));
    handles.delete(id);
  };

  const measure = (row: Row): VerifyResult => {
    const root = anchorRef.current?.getRootNode();
    return measureEntry(doc, row, root instanceof ShadowRoot ? root : null);
  };

  const setResult = (id: string, result: VerifyResult): void => {
    commit(
      rowsRef.current.map((row) =>
        row.id === id
          ? {
              ...row,
              result,
              // 새로고침 전 불일치는 남긴다. 정적 HTML 은 새로고침해야 화면이 바뀐다.
              stored:
                row.stored &&
                (result.kind === 'checking' ||
                  !isHere(row) ||
                  (!row.restored && result.kind !== 'match' && result.kind !== 'excluded')),
            }
          : row,
      ),
    );
  };

  const schedule = (id: string, attempt: number): void => {
    const delay = (VERIFY_DELAYS_MS[attempt] ?? 0) - (VERIFY_DELAYS_MS[attempt - 1] ?? 0);
    handles.set(
      id,
      timers.setTimeout(() => {
        handles.delete(id);
        const row = find(id);
        if (row === undefined) {
          return;
        }
        const result = measure(row);
        const final =
          result.kind === 'match' ||
          result.kind === 'excluded' ||
          (result.kind === 'unknown' && result.reason === 'state') ||
          attempt === VERIFY_DELAYS_MS.length - 1;
        if (final) {
          setResult(id, result);
        } else {
          schedule(id, attempt + 1);
        }
      }, delay),
    );
  };

  const start = (id: string): void => {
    setResult(id, { kind: 'checking' });
    schedule(id, 0);
  };

  const drop = (row: Row): void => {
    cancel(row.id);
    commit(
      rowsRef.current
        .filter(({ id }) => id !== row.id)
        .map((other) => {
          // 반영되지 않은 채 사라진 요청은 앞 요청의 기대값을 덮지 않는다.
          if (row.result !== undefined || other.overridden?.[row.id] === undefined) {
            return other;
          }
          const { [row.id]: _dropped, ...overridden } = other.overridden;
          return { ...other, overridden };
        }),
    );
  };

  return {
    cancelAll: (): void => {
      for (const id of Array.from(handles.keys())) {
        cancel(id);
      }
    },
    /** 큐 항목의 상태를 따라간다. 스토어가 미리보기를 먼저 지운 뒤 상태를 바꾼다. */
    follow: (items: readonly EditItem[]): void => {
      for (const row of rowsRef.current) {
        if (row.restored) {
          continue;
        }
        const item = items.find(({ serverId }) => serverId === row.id);
        if (item === undefined || item.status === 'skipped' || item.unknownAfterSync === true) {
          drop(row);
        } else if (item.status === 'applied' && row.result === undefined) {
          start(row.id);
        }
      }
    },
    /** 전송 직전에 부른다. changeId → 기대값. */
    prepare: (items: readonly EditItem[]): ReadonlyMap<string, VerifyEntry> =>
      new Map(
        items.flatMap((item) => {
          const entry = verifyEntryOf(doc, item);
          return entry === null ? [] : [[item.changeId, entry] as const];
        }),
      ),
    rememberSent: (
      prepared: ReadonlyMap<string, VerifyEntry>,
      pairs: readonly SendPair[],
    ): void => {
      let rows = rowsRef.current;
      for (const { fromId, serverId } of pairs) {
        const entry = prepared.get(fromId);
        if (entry === undefined) {
          continue;
        }
        const properties = entry.expected.map(({ property }) => property);
        rows = [
          ...rows.map((row) =>
            isSameTarget(row, entry)
              ? { ...row, overridden: { ...row.overridden, [serverId]: properties } }
              : row,
          ),
          { ...entry, id: serverId, restored: false, stored: true },
        ];
      }
      commit(rows);
    },
    /** 새로고침 뒤 데몬에 상태를 물을 id. */
    storedIds: (): string[] =>
      rowsRef.current
        .filter((row) => row.restored && row.result === undefined && isHere(row))
        .map(({ id }) => id),
    /** 큐에 행이 없는 항목의 상태를 데몬 알림·동기화에서 받는다. */
    resolve: (appliedIds: readonly string[], droppedIds: readonly string[]): void => {
      for (const row of rowsRef.current) {
        if (!row.restored || row.result !== undefined) {
          continue;
        }
        if (droppedIds.includes(row.id)) {
          drop(row);
        } else if (appliedIds.includes(row.id) && isHere(row)) {
          start(row.id);
        }
      }
    },
    /** 한 번만 다시 잰다. */
    recheck: (id: string): void => {
      const row = find(id);
      if (row !== undefined) {
        cancel(id);
        setResult(id, measure(row));
      }
    },
  };
};

export const useAppliedVerification = ({ items, doc, anchorRef, timers }: Options) => {
  const [rows, setRows] = useState<readonly Row[]>(() =>
    loadRecords(doc).map((entry) => ({ ...entry, restored: true, stored: true })),
  );
  const rowsRef = useRef(rows);
  const actions = useMemo(
    () => createActions({ doc, anchorRef, timers }, rowsRef, setRows),
    [doc, anchorRef, timers],
  );

  useEffect(() => {
    actions.follow(items);
  }, [actions, items, rows]);

  useEffect(() => actions.cancelAll, [actions]);

  const results = rows.flatMap(({ result }) =>
    result === undefined || result.kind === 'excluded' ? [] : [result.kind],
  );
  const count = (kind: VerifyResult['kind']): number =>
    results.filter((entry) => entry === kind).length;
  const summary: VerifySummaryCounts | null =
    results.length === 0
      ? null
      : {
          done: count('checking') === 0,
          total: results.length,
          matched: count('match'),
          unknown: count('unknown'),
        };
  const restored: RestoredResult[] = rows.flatMap((row) =>
    row.restored && row.result !== undefined
      ? [{ id: row.id, selector: row.selectors[0] ?? '', result: row.result }]
      : [],
  );
  return {
    ...actions,
    summary,
    restored,
    resultOf: (id: string): VerifyResult | undefined => rows.find((row) => row.id === id)?.result,
  };
};

export type AppliedVerification = ReturnType<typeof useAppliedVerification>;

/** 화면 표시에 필요한 부분. */
export type VerificationView = Pick<
  AppliedVerification,
  'summary' | 'restored' | 'resultOf' | 'recheck'
>;
