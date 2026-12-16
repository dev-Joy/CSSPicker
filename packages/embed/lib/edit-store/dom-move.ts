import type { DomMoveMutation, ReactTarget, StyleContext } from '@csspicker/shared';
import { createBaseline } from '../diff/baseline';
import { UNRESOLVED_LOCATION } from '../fiber/resolve-react-target';
import type { EditItem, EditState } from './types';
import { selectMoveEditLocked, selectMoveHistory } from './selectors';

// INT-20261215-140844 — dom_move 큐 항목 생성·Undo/Redo 단축키 판정(SidePanel 공용 순수 함수).

export const originOfUrl = (url: string | undefined): string | null => {
  if (url === undefined || url.length === 0) {
    return null;
  }
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
};

export const DEFAULT_MOVE_STYLE_CONTEXT: StyleContext = {
  detectedSystem: 'plain-css',
  cssLayers: [],
  hasUnlayeredConflict: false,
  recommendedEdit: 'plain-css-file',
};

/**
 * content 의 DOM_MOVE_COMMITTED 를 큐 항목으로 변환한다.
 * `hiddenByUndo` 가 true 면 커밋 확정 전 Undo 된 이동으로, 숨김 항목(Redo 대상)으로만 기록한다(FR-09.4).
 */
export const domMoveEditItemOf = (
  moveId: string,
  mutation: DomMoveMutation,
  tabId: number,
  frameId: number,
  pageUrl: string,
  hiddenByUndo = false,
): EditItem => {
  const reactTarget: ReactTarget = mutation.movedReactTarget ?? {
    fiberKey: 'unknown',
    location: mutation.movedElementSource ?? { ...UNRESOLVED_LOCATION },
    componentChain: [],
    slotSelector: mutation.movedSelector,
    scope: 'instance',
  };
  return {
    changeId: moveId,
    tabId,
    frameId,
    origin: originOfUrl(pageUrl) ?? '',
    pageUrl,
    status: 'draft',
    reactTarget,
    styleContext: DEFAULT_MOVE_STYLE_CONTEXT,
    baseline: createBaseline([], []),
    edits: {},
    units: {},
    changes: [],
    instanceCount: null,
    instanceConfirmed: true,
    previewEnabled: false,
    previewTargets: { scope: 'instance' },
    kind: 'dom_move',
    domMove: mutation,
    hiddenByUndo,
  };
};

export type MoveShortcutKey = Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'shiftKey'>;

/**
 * 키 입력을 이동 Undo/Redo 단축키로 판정한다. 전송 중(FR-09.2)이거나 해당 카운트가 0 이면 null.
 * 편집 가능한 포커스 대상 여부는 호출부가 먼저 거른다.
 */
export const domMoveShortcutOf = (
  event: MoveShortcutKey,
  state: EditState,
): 'undo' | 'redo' | null => {
  if (selectMoveEditLocked(state)) {
    return null;
  }
  const key = event.key.toLowerCase();
  const mod = event.metaKey || event.ctrlKey;
  const isUndo = mod && !event.shiftKey && key === 'z';
  const isRedo =
    (mod && event.shiftKey && key === 'z') ||
    (event.ctrlKey && !event.metaKey && !event.shiftKey && key === 'y');
  const counts = selectMoveHistory(state);
  if (isUndo && counts.undoCount > 0) {
    return 'undo';
  }
  if (isRedo && counts.redoCount > 0) {
    return 'redo';
  }
  return null;
};
