import { formatSourceLocation } from '@csspicker/shared';
import type {
  PendingChange,
  PendingChangeDraftInput,
  PostChangesResponse,
  ReactTarget,
  TooManyRequestsReason,
} from '@csspicker/shared';
import { draftInputOf, type EditItem, type SendPair } from './types';

// FR-08·B-01·E-21 — POST /changes 묶음 전송은 1회. 응답 changes[] 는 clientChangeId 로만 짝짓고
// (응답 순서 비의존), DELETE 409 는 claimed 잠금, release 는 POST /changes/release 로 위임한다.

export type PostOutcome =
  | { readonly kind: 'ok'; readonly response: PostChangesResponse }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'invalid'; readonly issues: readonly string[] }
  /** spec §6.4 — 데몬 과부하·큐 초과(429). 자동 재시도하지 않고 로컬 draft 를 유지한다. */
  | {
      readonly kind: 'rate_limited';
      readonly reason: TooManyRequestsReason;
      readonly retryAfterMs: number;
    }
  | { readonly kind: 'network' };

export type DeleteOutcome =
  | { readonly kind: 'ok'; readonly deleted: boolean }
  | { readonly kind: 'claimed' }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type ReleaseOutcome =
  | {
      readonly kind: 'ok';
      readonly releasedIds: readonly string[];
      readonly notFoundIds: readonly string[];
    }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

export type BatchDeps = {
  readonly postChanges: (items: readonly PendingChangeDraftInput[]) => Promise<PostOutcome>;
  readonly deleteChange: (serverId: string) => Promise<DeleteOutcome>;
  readonly releaseChanges: (ids: readonly string[]) => Promise<ReleaseOutcome>;
};

export type SendDraftsResult =
  | { readonly kind: 'ok'; readonly pairs: SendPair[] }
  | { readonly kind: 'partial'; readonly pairs: SendPair[]; readonly missingIds: string[] }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'invalid'; readonly issues: readonly string[] }
  | {
      readonly kind: 'rate_limited';
      readonly reason: TooManyRequestsReason;
      readonly retryAfterMs: number;
    }
  | { readonly kind: 'network' };

export const definitionLocationTextOf = (change: {
  readonly reactTarget: ReactTarget;
}): string | undefined => {
  const node = change.reactTarget.componentChain.find(
    (entry) => entry.definitionLocation !== undefined,
  );
  return node?.definitionLocation === undefined
    ? undefined
    : formatSourceLocation(node.definitionLocation);
};

/** 현재 탭 draft 를 한 번에 전송하고, 응답을 clientChangeId → 데몬 id 로 재키잉한다. */
export const sendDrafts = async (
  deps: BatchDeps,
  items: readonly EditItem[],
): Promise<SendDraftsResult> => {
  const drafts = items.filter((item) => item.status === 'draft');
  if (drafts.length === 0) {
    return { kind: 'ok', pairs: [] };
  }
  const outcome = await deps.postChanges(drafts.map(draftInputOf));
  if (outcome.kind !== 'ok') {
    return outcome;
  }

  const byClientId = new Map<string, PendingChange>();
  for (const change of outcome.response.changes) {
    if (!byClientId.has(change.clientChangeId)) {
      byClientId.set(change.clientChangeId, change);
    }
  }

  const pairs: SendPair[] = [];
  const missingIds: string[] = [];
  for (const item of drafts) {
    const change = byClientId.get(item.changeId);
    if (change === undefined) {
      missingIds.push(item.changeId);
      continue;
    }
    const definitionLocationText = definitionLocationTextOf(change);
    const warnings = change.warnings ?? [];
    pairs.push({
      fromId: item.changeId,
      toId: change.id,
      serverId: change.id,
      ...(definitionLocationText === undefined ? {} : { definitionLocationText }),
      ...(warnings.length === 0 ? {} : { warnings }),
      ...(change.verification === undefined ? {} : { verification: change.verification }),
    });
  }
  if (missingIds.length > 0) {
    return { kind: 'partial', pairs, missingIds };
  }
  return { kind: 'ok', pairs };
};

export const deleteChange = async (deps: BatchDeps, serverId: string): Promise<DeleteOutcome> =>
  deps.deleteChange(serverId);

export const releaseChanges = async (
  deps: BatchDeps,
  ids: readonly string[],
): Promise<ReleaseOutcome> => {
  if (ids.length === 0) {
    return { kind: 'ok', releasedIds: [], notFoundIds: [] };
  }
  return deps.releaseChanges(ids);
};

export type UndoOutcome =
  | { readonly kind: 'local' }
  | { readonly kind: 'deleted' }
  | { readonly kind: 'claimed' }
  | { readonly kind: 'pairing-required' }
  | { readonly kind: 'network' };

/** draft 는 로컬 삭제, pending 은 DELETE /changes/:id. claimed 는 잠금(E-10). */
export const undoItem = async (deps: BatchDeps, item: EditItem): Promise<UndoOutcome> => {
  if (item.status === 'draft') {
    return { kind: 'local' };
  }
  if (item.status !== 'pending' || item.serverId === undefined) {
    return { kind: 'claimed' };
  }
  const outcome = await deleteChange(deps, item.serverId);
  switch (outcome.kind) {
    case 'ok':
      return { kind: 'deleted' };
    case 'claimed':
      return { kind: 'claimed' };
    case 'pairing-required':
      return { kind: 'pairing-required' };
    default:
      return { kind: 'network' };
  }
};

/** D-22 강제 해제 — 사용자 확인 1회 후 기존 POST /changes/release 를 호출한다. */
export const forceRelease = async (
  deps: BatchDeps,
  ids: readonly string[],
): Promise<ReleaseOutcome> => releaseChanges(deps, ids);
