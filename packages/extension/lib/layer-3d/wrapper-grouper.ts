import type { LayerRect, WrapperCluster } from '@csspicker/shared';
import type { NodeDraft } from './snapshot';

// FR-13·E-18 — 동일 rect(±2px) 연속 라이브러리 래퍼 병합.
// 사용자 컴포넌트 층이 끼면 앞뒤 라이브러리 층을 별도 WrapperCluster 로 분할한다(사용자 층은 접지 않음).

export const RECT_TOLERANCE_PX = 2 as const;

export const rectsClose = (
  left: LayerRect | null,
  right: LayerRect | null,
  tolerance: number = RECT_TOLERANCE_PX,
): boolean => {
  if (left === null || right === null) {
    return false;
  }
  return (
    Math.abs(left.x - right.x) <= tolerance &&
    Math.abs(left.y - right.y) <= tolerance &&
    Math.abs(left.width - right.width) <= tolerance &&
    Math.abs(left.height - right.height) <= tolerance
  );
};

type Run = {
  readonly seed: NodeDraft;
  members: NodeDraft[];
};

/**
 * depth 순 연속 + rect ±tolerance + isLibrary 인 노드만 병합한다.
 * 2개 이상인 run 만 WrapperCluster 로 만든다(expanded: false).
 */
export const groupWrapperClusters = (
  drafts: readonly NodeDraft[],
  tolerance: number = RECT_TOLERANCE_PX,
): WrapperCluster[] => {
  const clusters: WrapperCluster[] = [];
  // z-stack 레이어이므로 depth 오름차순(동일 depth 는 입력 순서)으로 연속성을 판정한다.
  const ordered = [...drafts].sort((left, right) => left.depth - right.depth);
  let run: Run | null = null;

  const flush = (): void => {
    if (run === null || run.members.length < 2) {
      run = null;
      return;
    }
    const first = run.members[0];
    if (first === undefined || first.rect === null) {
      run = null;
      return;
    }
    clusters.push({
      clusterId: `wrapper-${clusters.length + 1}-${first.nodeId}`,
      nodeIds: run.members.map((member) => member.nodeId),
      rect: first.rect,
      expanded: false,
    });
    run = null;
  };

  for (const draft of ordered) {
    if (!draft.isLibrary || draft.rect === null) {
      flush();
      continue;
    }
    if (run !== null && rectsClose(run.seed.rect, draft.rect, tolerance)) {
      run.members.push(draft);
      continue;
    }
    flush();
    run = { seed: draft, members: [draft] };
  }
  flush();

  return clusters;
};
