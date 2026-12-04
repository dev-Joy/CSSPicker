import type { GetChangesResponse, PendingResponse } from '@csspicker/shared';

// spec §6.4.6 — 재연결 후 재동기화: 응답에 없는 로컬 미종결 ID 를 종결로 간주해 ②에 sync:resolved 전달(E-22).

export type SyncResolved = {
  readonly appliedIds: string[];
  readonly skipped: Array<{ id: string; reason: string }>;
  /** 데몬 재기동 등으로 큐에서 사라진 ID. */
  readonly unknownIds: string[];
};

/** pending/claimed 응답에 없는(=종결 후보) 로컬 ID 목록. */
export const missingFromPending = (
  localUnresolvedIds: readonly string[],
  pendingResp: Pick<PendingResponse, 'changes'>,
): string[] => {
  const open = new Set(pendingResp.changes.map((change) => change.id));
  return [...new Set(localUnresolvedIds)].filter((id) => !open.has(id));
};

export const computeSyncResolved = (
  localUnresolvedIds: readonly string[],
  pendingResp: Pick<PendingResponse, 'changes'>,
  byIdsResp: Pick<GetChangesResponse, 'changes'> | null,
): SyncResolved => {
  const result: SyncResolved = { appliedIds: [], skipped: [], unknownIds: [] };
  const byId = new Map((byIdsResp?.changes ?? []).map((change) => [change.id, change]));
  for (const id of missingFromPending(localUnresolvedIds, pendingResp)) {
    const change = byId.get(id);
    if (change === undefined) {
      result.unknownIds.push(id);
    } else if (change.status === 'applied') {
      result.appliedIds.push(id);
    } else if (change.status === 'skipped') {
      result.skipped.push({ id, reason: change.skipReason ?? '' });
    }
    // pending·claimed(조회 사이 경합) 또는 draft 는 미종결로 유지한다.
  }
  return result;
};
