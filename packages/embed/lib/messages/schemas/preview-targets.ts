import { ChangeScopeSchema, DocumentTargetSchema } from '@csspicker/shared';
import type { InlineStylePreviewSetPayload, PreviewSetPayload, SavedLayout } from '../types';
import { isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, ok, type ParseResult } from './parse-result';

export const parsePreviewTargets = (value: unknown): ParseResult<PreviewSetPayload['targets']> => {
  if (!isRecord(value)) {
    return fail();
  }
  const scope = ChangeScopeSchema.safeParse(value['scope']);
  if (!scope.success) {
    return fail();
  }
  const slotSelector = value['slotSelector'];
  if (slotSelector !== undefined && typeof slotSelector !== 'string') {
    return fail();
  }
  const mountTokens = value['mountTokens'];
  if (
    mountTokens !== undefined &&
    (!Array.isArray(mountTokens) || !mountTokens.every((token) => typeof token === 'string'))
  ) {
    return fail();
  }
  return ok({
    scope: scope.data,
    ...(typeof slotSelector === 'string' ? { slotSelector } : {}),
    ...(Array.isArray(mountTokens) ? { mountTokens: mountTokens as string[] } : {}),
  });
};

/** 같은 창의 패널이 만들고, 적용할 값은 적용 직전에 다시 검증한다. */
export const isLayoutLayer = (value: Record<string, unknown>): boolean =>
  [value['self'], value['parent']].every(
    (entries) =>
      Array.isArray(entries) &&
      entries.every(
        (entry) =>
          isRecord(entry) &&
          typeof entry['property'] === 'string' &&
          typeof entry['value'] === 'string',
      ),
  );

const isSavedLayout = (value: unknown): value is SavedLayout =>
  isRecord(value) && isRecord(value['placed']) && isLayoutLayer(value);

export const parseInlineTargetFields = (
  value: Record<string, unknown>,
): ParseResult<Omit<InlineStylePreviewSetPayload, 'declarations' | 'llmPatches'>> => {
  const { tabId, changeId, requestSeq, saved } = value;
  const targets = parsePreviewTargets(value['targets']);
  const documentTarget = DocumentTargetSchema.optional().safeParse(value['documentTarget']);
  if (
    !isInteger(tabId) ||
    !isNonEmptyString(changeId) ||
    !isOptionalInteger(requestSeq) ||
    (saved !== undefined && !isSavedLayout(saved)) ||
    !targets.ok ||
    !documentTarget.success
  ) {
    return fail();
  }
  return ok({
    tabId,
    changeId,
    targets: targets.value,
    ...(documentTarget.data === undefined ? {} : { documentTarget: documentTarget.data }),
    ...(requestSeq === undefined ? {} : { requestSeq }),
    ...(saved === undefined ? {} : { saved }),
  });
};
