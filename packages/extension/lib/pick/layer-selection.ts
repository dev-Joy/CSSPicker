export const MAX_LAYER_SELECTION_INDEX = 64;

export const LAYER_SELECTION_SOURCES = ['chain', 'stack', 'snapshot-node'] as const;

export type LayerSelectionSource = (typeof LAYER_SELECTION_SOURCES)[number];

export type SnapshotNodeSelection = {
  readonly source: 'snapshot-node';
  readonly snapshotId: string;
  readonly nodeId: string;
};

/**
 * 층 식별자 판별 유니언(D-02 · D-06 · INT-20261206-005146).
 * - 'chain': 확정 좌표 기준 요소에서 parentElement 를 index 회 상향 탐색한 조상 요소
 * - 'stack': 확정 좌표 elementsFromPoint 후보 배열(자기 요소 제외)의 index 번째 요소
 * - 'snapshot-node': 3D 스냅샷 인스턴스(snapshotId)와 노드(nodeId)로 직접 바인딩된 비좌표 요소
 */
export type LayerSelection =
  | { readonly source: 'chain'; readonly index: number }
  | { readonly source: 'stack'; readonly index: number }
  | SnapshotNodeSelection;

export type ResolveLayerTargetInput = {
  readonly selection: LayerSelection;
  readonly point?: { readonly x: number; readonly y: number };
};

export type ResolveLayerTargetDeps = {
  readonly doc: Document;
  readonly elementsAt?: (x: number, y: number) => readonly Element[];
  readonly elementAt?: (x: number, y: number) => Element | null;
  readonly resolveSnapshotNode?: (snapshotId: string, nodeId: string) => Element | null;
  readonly isExcluded?: (element: Element) => boolean;
};

export type ResolveLayerTargetResult =
  | { readonly ok: true; readonly element: Element }
  | {
      readonly ok: false;
      readonly reason: 'missing-point' | 'invalid-index' | 'target-not-found' | 'out-of-range';
    };

const isValidLayerIndex = (value: unknown): value is number =>
  typeof value === 'number' &&
  Number.isInteger(value) &&
  value >= 0 &&
  value < MAX_LAYER_SELECTION_INDEX;

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0;

export const isLayerSelection = (value: unknown): value is LayerSelection => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  const source = record['source'];
  if (source === 'snapshot-node') {
    return isNonEmptyString(record['snapshotId']) && isNonEmptyString(record['nodeId']);
  }
  const index = record['index'];
  return (source === 'chain' || source === 'stack') && isValidLayerIndex(index);
};

export const parseLayerSelection = (value: unknown): LayerSelection | null => {
  if (!isLayerSelection(value)) {
    return null;
  }
  if (value.source === 'snapshot-node') {
    return {
      source: 'snapshot-node',
      snapshotId: value.snapshotId,
      nodeId: value.nodeId,
    };
  }
  return { source: value.source, index: value.index };
};

const defaultElementsAt = (doc: Document, x: number, y: number): readonly Element[] => {
  try {
    return typeof doc.elementsFromPoint === 'function' ? doc.elementsFromPoint(x, y) : [];
  } catch {
    return [];
  }
};

const defaultElementAt = (doc: Document, x: number, y: number): Element | null => {
  try {
    return typeof doc.elementFromPoint === 'function' ? doc.elementFromPoint(x, y) : null;
  } catch {
    return null;
  }
};

export const resolveLayerTarget = (
  input: ResolveLayerTargetInput,
  deps: ResolveLayerTargetDeps,
): ResolveLayerTargetResult => {
  if (!isLayerSelection(input.selection)) {
    return { ok: false, reason: 'invalid-index' };
  }

  const { selection, point } = input;
  const isExcluded = deps.isExcluded ?? (() => false);

  if (selection.source === 'snapshot-node') {
    const resolved = deps.resolveSnapshotNode?.(selection.snapshotId, selection.nodeId) ?? null;
    if (resolved === null || !resolved.isConnected || isExcluded(resolved)) {
      return { ok: false, reason: 'target-not-found' };
    }
    return { ok: true, element: resolved };
  }

  if (point === undefined || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
    return { ok: false, reason: 'missing-point' };
  }

  const rawElements =
    deps.elementsAt !== undefined
      ? deps.elementsAt(point.x, point.y)
      : defaultElementsAt(deps.doc, point.x, point.y);
  const candidates = rawElements.filter((element) => !isExcluded(element));

  if (selection.source === 'chain') {
    let base: Element | null = candidates[0] ?? null;
    if (base === null) {
      const single =
        deps.elementAt !== undefined
          ? deps.elementAt(point.x, point.y)
          : defaultElementAt(deps.doc, point.x, point.y);
      base = single !== null && !isExcluded(single) ? single : null;
    }
    if (base === null) {
      return { ok: false, reason: 'target-not-found' };
    }
    let current: Element | null = base;
    for (let step = 0; step < selection.index; step += 1) {
      current = current.parentElement;
      if (current === null || isExcluded(current)) {
        return { ok: false, reason: 'out-of-range' };
      }
    }
    return { ok: true, element: current };
  }

  // source === 'stack'
  if (candidates.length === 0) {
    return { ok: false, reason: 'target-not-found' };
  }
  const matched = candidates[selection.index];
  if (matched === undefined) {
    return { ok: false, reason: 'out-of-range' };
  }
  return { ok: true, element: matched };
};
