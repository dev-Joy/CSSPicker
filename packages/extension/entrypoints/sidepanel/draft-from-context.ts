import type {
  ChangeScope,
  ChangeWarning,
  DocumentTarget,
  ReactTarget,
  StyleContext,
} from '@csspicker/shared';
import { createBaseline } from '../../lib/diff/baseline';
import type { EditItem } from '../../lib/edit-store/types';
import { newChangeId } from '../../lib/ids/uuid';
import type { EditContextResult } from '../../lib/messages/types';

// SidePanel Pick 선택 상태 + 편집 컨텍스트 → 로컬 Draft(EditItem) 조립(App.tsx 에서 순수 이동, 동작 동일).

export type Selection = {
  readonly pickId: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly pageUrl: string;
  readonly reactTarget: ReactTarget;
  readonly styleContext: StyleContext;
  readonly warnings: readonly ChangeWarning[];
  readonly documentTarget?: DocumentTarget;
};

const originOf = (url: string): string => {
  try {
    return new URL(url).origin;
  } catch {
    return '';
  }
};

export const draftFromContext = (
  selection: Selection,
  context: EditContextResult,
  tabId: number,
  frameId: number,
  scope: ChangeScope,
): EditItem => {
  const baseline = createBaseline(context.authored, []);
  const styleContext: StyleContext = {
    ...selection.styleContext,
    viewportWidth: context.viewportWidth,
    colorScheme: context.colorScheme,
    cssVariables: context.cssVariables,
    pseudoState: 'default',
  };
  const reactTarget = context.reactTarget ?? selection.reactTarget;
  const slotSelector = reactTarget.slotSelector.trim();
  return {
    changeId: newChangeId(),
    tabId,
    frameId,
    origin: originOf(selection.pageUrl),
    pageUrl: selection.pageUrl,
    status: 'draft',
    reactTarget: { ...reactTarget, scope },
    styleContext,
    baseline,
    edits: {},
    units: {},
    changes: [],
    instanceCount: context.instanceCount,
    instanceCountTruncated: context.instanceCountTruncated,
    rootFontSizePx: context.rootFontSizePx,
    instanceConfirmed: false,
    previewEnabled: true,
    previewTargets: {
      scope,
      ...(slotSelector.length === 0 ? {} : { slotSelector }),
      mountTokens: context.targetKeySet,
    },
    ...(selection.warnings.length === 0 ? {} : { warnings: selection.warnings }),
    ...(selection.documentTarget === undefined ? {} : { documentTarget: selection.documentTarget }),
    ...(context.styleProps === undefined ? {} : { styleProps: context.styleProps }),
  };
};
