import {
  MAX_PENDING_QUEUE_SIZE,
  OUTSIDE_ROOT_TTL_MS,
  TERMINAL_RETENTION_MS,
  canDelete,
  canTransition,
  isTerminal,
  type AppliedResponse,
  type ChangeStatus,
  type PendingChange,
  type ReleaseResponse,
  type SkippedItem,
  type WsServerEvent,
} from '@csspicker/shared';

// spec §6.3 큐 상태 머신 — 전이는 canTransition 판정만 허용, 메모리 저장
export type ChangeStoreOptions = {
  readonly claimTimeoutMs: number;
  readonly emit: (event: WsServerEvent) => void;
  readonly now?: () => number;
  readonly retentionMs?: number;
  /** `path-outside-project-root` 차단 항목 자동 정리 TTL(기본 10분). */
  readonly outsideRootTtlMs?: number;
  /** 활성(pending+claimed) 큐 상한(기본 1000). */
  readonly maxPendingQueueSize?: number;
};

export type ListPendingOptions = {
  readonly limit?: number;
  readonly includeClaimed?: boolean;
  /** Step 5 workspaceRoot 격리 필터 주입 지점. */
  readonly predicate?: (change: PendingChange) => boolean;
};

/** POST /changes/claim — pending → claimed 원자 전이 대상 선택. */
export type ClaimOptions = {
  /** 지정 시 해당 id 만 선점(그중 pending 이 아닌 항목은 제외). */
  readonly ids?: readonly string[];
  readonly limit?: number;
  readonly predicate?: (change: PendingChange) => boolean;
};

export type MarkAppliedResult = AppliedResponse;

export type ReleaseResult = ReleaseResponse;

export type RemoveResult = 'deleted' | 'not-found' | 'conflict';

/** `store.add` 결과 — 큐 상한 초과 시 부분 삽입 없이 원자적 거부(FR-05). */
export type AddResult =
  | { readonly added: true }
  | { readonly added: false; readonly reason: 'queue-full'; readonly retryAfterMs: number };

export const QUEUE_FULL_RETRY_AFTER_MS = 5_000;

/** 격리 필터의 교차 확정 결과(§6.6.5-2) 반영 대상 필드 — 상태·식별자는 바꾸지 않는다. */
export type ChangeResolutionPatch = Pick<PendingChange, 'reactTarget' | 'verification'>;

export type ChangeStore = {
  add(changes: readonly PendingChange[]): AddResult;
  listPending(options?: ListPendingOptions): PendingChange[];
  /** pending → claimed 전이 후 선점된 항목을 반환한다(원자적, change:claimed 발행). */
  claim(options?: ClaimOptions): PendingChange[];
  /** pending/claimed 항목의 reactTarget·verification 갱신. 대상 없음·종결이면 false. */
  updateResolution(id: string, patch: ChangeResolutionPatch): boolean;
  markApplied(ids: readonly string[], skipped?: readonly SkippedItem[]): MarkAppliedResult;
  release(ids: readonly string[]): ReleaseResult;
  remove(id: string): RemoveResult;
  getByIds(ids: readonly string[]): { changes: PendingChange[]; notFoundIds: string[] };
  counts(): { pendingCount: number; claimedCount: number };
  /** claim 타임아웃 → pending 복귀, 종결 보존 기간 경과 레코드 제거. */
  sweep(): void;
  dispose(): void;
};

type Entry = {
  change: PendingChange;
  /** 적재 시각 — `path-outside-project-root` 차단 항목 TTL·우선 축출(FIFO) 기준. */
  addedAt: number;
  claimedAt?: number;
  terminalAt?: number;
};

const NO_TAB = 'no-tab';

/** tabId 별로 id 를 묶는다(이벤트 탭 라우팅용). */
const groupIdsByTab = (
  changes: readonly PendingChange[],
): Array<{ ids: string[]; tabId?: number }> => {
  const groups = new Map<number | typeof NO_TAB, string[]>();
  for (const change of changes) {
    const key = change.tabId ?? NO_TAB;
    const ids = groups.get(key) ?? [];
    ids.push(change.id);
    groups.set(key, ids);
  }
  return [...groups].map(([key, ids]) => (key === NO_TAB ? { ids } : { ids, tabId: key }));
};

const snapshot = (change: PendingChange): PendingChange => structuredClone(change);

export const createChangeStore = (options: ChangeStoreOptions): ChangeStore => {
  const now = options.now ?? Date.now;
  const retentionMs = options.retentionMs ?? TERMINAL_RETENTION_MS;
  const outsideRootTtlMs = options.outsideRootTtlMs ?? OUTSIDE_ROOT_TTL_MS;
  const maxPendingQueueSize = options.maxPendingQueueSize ?? MAX_PENDING_QUEUE_SIZE;
  const entries = new Map<string, Entry>();

  const isOutsideRootBlocked = (entry: Entry): boolean =>
    entry.change.status === 'pending' &&
    entry.change.verification?.reason === 'path-outside-project-root';

  const activeCount = (): number => {
    let count = 0;
    for (const entry of entries.values()) {
      const { status } = entry.change;
      if (status === 'pending' || status === 'claimed') {
        count += 1;
      }
    }
    return count;
  };

  const transition = (entry: Entry, to: ChangeStatus): boolean => {
    if (!canTransition(entry.change.status, to)) {
      return false;
    }
    entry.change = { ...entry.change, status: to };
    if (to === 'claimed') {
      entry.claimedAt = now();
    } else {
      delete entry.claimedAt;
    }
    if (isTerminal(to)) {
      entry.terminalAt = now();
    }
    return true;
  };

  const emitGrouped = (
    type: 'change:pending' | 'change:claimed' | 'change:applied',
    changes: readonly PendingChange[],
  ): void => {
    for (const payload of groupIdsByTab(changes)) {
      options.emit({ type, payload });
    }
  };

  return {
    add(changes) {
      // 신규(또는 종결 레코드 덮어쓰기) id 만 활성 수를 증가시킨다.
      const newActiveIds = new Set<string>();
      for (const change of changes) {
        const existing = entries.get(change.id);
        if (existing === undefined || isTerminal(existing.change.status)) {
          newActiveIds.add(change.id);
        }
      }
      const active = activeCount();
      if (active + newActiveIds.size > maxPendingQueueSize) {
        // 사전 계산: 차단 항목을 오래된 순으로 필요한 만큼만 축출한다(부분 삽입 없음).
        const need = active + newActiveIds.size - maxPendingQueueSize;
        const evictable = [...entries.entries()]
          .filter(([, entry]) => isOutsideRootBlocked(entry))
          .sort(([, left], [, right]) => left.addedAt - right.addedAt);
        if (evictable.length < need) {
          return { added: false, reason: 'queue-full', retryAfterMs: QUEUE_FULL_RETRY_AFTER_MS };
        }
        for (const [id] of evictable.slice(0, need)) {
          entries.delete(id);
        }
      }
      const addedAt = now();
      for (const change of changes) {
        entries.set(change.id, { change: snapshot(change), addedAt });
      }
      if (changes.length > 0) {
        emitGrouped('change:pending', changes);
      }
      return { added: true };
    },

    listPending(listOptions = {}) {
      const { limit, includeClaimed = false, predicate } = listOptions;
      const selected: Entry[] = [];
      for (const entry of entries.values()) {
        if (limit !== undefined && selected.length >= limit) {
          break;
        }
        const { status } = entry.change;
        const visible = status === 'pending' || (includeClaimed && status === 'claimed');
        if (visible && (predicate === undefined || predicate(entry.change))) {
          selected.push(entry);
        }
      }
      return selected.map((entry) => snapshot(entry.change));
    },

    claim(claimOptions = {}) {
      const { ids, limit, predicate } = claimOptions;
      const idFilter = ids === undefined ? null : new Set(ids);
      const selected: Entry[] = [];
      for (const entry of entries.values()) {
        if (limit !== undefined && selected.length >= limit) {
          break;
        }
        if (entry.change.status !== 'pending') {
          continue;
        }
        if (idFilter !== null && !idFilter.has(entry.change.id)) {
          continue;
        }
        if (predicate !== undefined && !predicate(entry.change)) {
          continue;
        }
        selected.push(entry);
      }
      const claimed = selected
        .filter((entry) => transition(entry, 'claimed'))
        .map((entry) => entry.change);
      if (claimed.length > 0) {
        emitGrouped('change:claimed', claimed);
      }
      return claimed.map((change) => snapshot(change));
    },

    updateResolution(id, patch) {
      const entry = entries.get(id);
      if (entry === undefined || isTerminal(entry.change.status)) {
        return false;
      }
      const { reactTarget, verification } = structuredClone(patch);
      entry.change = {
        ...entry.change,
        reactTarget,
        ...(verification === undefined ? {} : { verification }),
      };
      return true;
    },

    markApplied(ids, skipped = []) {
      const result: MarkAppliedResult = { appliedIds: [], skippedIds: [], notFoundIds: [] };
      const applied: PendingChange[] = [];
      const skippedItems: Array<{ id: string; reason: string; tabId?: number }> = [];
      for (const id of new Set(ids)) {
        const entry = entries.get(id);
        if (entry !== undefined && transition(entry, 'applied')) {
          result.appliedIds.push(id);
          applied.push(entry.change);
        } else {
          result.notFoundIds.push(id);
        }
      }
      const seenSkipped = new Set<string>();
      for (const { id, reason } of skipped) {
        // 같은 요청의 중복 skipped 항목·ids 에서 이미 applied 처리된 항목은 무시한다(applied 우선).
        if (seenSkipped.has(id) || result.appliedIds.includes(id)) {
          continue;
        }
        seenSkipped.add(id);
        const entry = entries.get(id);
        if (entry !== undefined && transition(entry, 'skipped')) {
          entry.change = { ...entry.change, skipReason: reason };
          result.skippedIds.push(id);
          const { tabId } = entry.change;
          skippedItems.push(tabId === undefined ? { id, reason } : { id, reason, tabId });
        } else if (!result.notFoundIds.includes(id)) {
          result.notFoundIds.push(id);
        }
      }
      if (applied.length > 0) {
        emitGrouped('change:applied', applied);
      }
      if (skippedItems.length > 0) {
        options.emit({ type: 'change:skipped', payload: { items: skippedItems } });
      }
      return result;
    },

    release(ids) {
      const result: ReleaseResult = { releasedIds: [], notFoundIds: [] };
      for (const id of new Set(ids)) {
        const entry = entries.get(id);
        // claimed → pending 만 허용(멱등: 이미 pending·종결·미존재는 notFoundIds)
        if (
          entry !== undefined &&
          entry.change.status === 'claimed' &&
          transition(entry, 'pending')
        ) {
          result.releasedIds.push(id);
        } else {
          result.notFoundIds.push(id);
        }
      }
      if (result.releasedIds.length > 0) {
        options.emit({ type: 'change:released', payload: { ids: [...result.releasedIds] } });
      }
      return result;
    },

    remove(id) {
      const entry = entries.get(id);
      if (entry === undefined || isTerminal(entry.change.status)) {
        return 'not-found';
      }
      if (!canDelete(entry.change.status)) {
        return 'conflict';
      }
      entries.delete(id);
      return 'deleted';
    },

    getByIds(ids) {
      const changes: PendingChange[] = [];
      const notFoundIds: string[] = [];
      for (const id of new Set(ids)) {
        const entry = entries.get(id);
        if (entry === undefined) {
          notFoundIds.push(id);
        } else {
          changes.push(snapshot(entry.change));
        }
      }
      return { changes, notFoundIds };
    },

    counts() {
      let pendingCount = 0;
      let claimedCount = 0;
      for (const { change } of entries.values()) {
        if (change.status === 'pending') {
          pendingCount += 1;
        } else if (change.status === 'claimed') {
          claimedCount += 1;
        }
      }
      return { pendingCount, claimedCount };
    },

    sweep() {
      const current = now();
      // D-04: 루트 밖 차단 항목은 짧은 TTL(10분)로 먼저 자동 정리한다(종결 1시간 보존과 분리).
      for (const [id, entry] of entries) {
        if (isOutsideRootBlocked(entry) && current - entry.addedAt >= outsideRootTtlMs) {
          entries.delete(id);
        }
      }
      const released: string[] = [];
      for (const [id, entry] of entries) {
        if (
          entry.change.status === 'claimed' &&
          entry.claimedAt !== undefined &&
          current - entry.claimedAt >= options.claimTimeoutMs &&
          transition(entry, 'pending')
        ) {
          released.push(id);
        } else if (entry.terminalAt !== undefined && current - entry.terminalAt >= retentionMs) {
          entries.delete(id);
        }
      }
      if (released.length > 0) {
        options.emit({ type: 'change:released', payload: { ids: released } });
      }
    },

    dispose() {
      entries.clear();
    },
  };
};
