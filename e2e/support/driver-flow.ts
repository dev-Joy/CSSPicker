import type { Locator } from '@playwright/test';
import type { StylePendingChangeDraftInput } from '@csspicker/shared';
import type { Stack } from '../fixtures/stack';
import { buildDriverDraft, type DriverPick } from './draft';
import { captureInspectorPick, type EditContextResult } from './inspector';

export type RealDriverDraft = {
  readonly pick: DriverPick;
  readonly editContext: EditContextResult;
  readonly pickId: string;
  readonly draft: StylePendingChangeDraftInput;
};

export type CreateRealDraftOptions = {
  readonly scope?: 'instance' | 'component' | 'slot';
  readonly forceBeforeNull?: boolean;
  readonly property?: string;
  readonly after?: string;
};

/** 실제 클릭 Pick → EDIT_CONTEXT_RESULT → script embed 패널 드래프트(B-03 경로). */
export const createRealDraft = async (
  stack: Stack,
  locator: Locator,
  options: CreateRealDraftOptions = {},
): Promise<RealDriverDraft> => {
  await stack.activateTab();
  const { pick, editContext, pickId } = await captureInspectorPick(stack.page, locator);
  const draft = buildDriverDraft({
    pick,
    editContext,
    pageUrl: stack.page.url(),
    tabId: stack.fixtureTabId,
    ...(options.scope === undefined ? {} : { scope: options.scope }),
    ...(options.forceBeforeNull === true ? { forceBeforeNull: true } : {}),
    ...(options.property === undefined ? {} : { property: options.property }),
    ...(options.after === undefined ? {} : { after: options.after }),
  });
  return { pick, editContext, pickId, draft };
};
