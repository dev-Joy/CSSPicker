import { ChangeScopeSchema, PreviewPatchSchema } from '@csspicker/shared';
import type {
  AgentPreviewClearPayload,
  AgentPreviewPatch,
  AgentPreviewResultPayload,
  AgentPreviewSetPayload,
  PreviewClearPayload,
  PreviewRekeyPayload,
  PreviewRemoveItemPayload,
  PreviewResetTabPayload,
  PreviewSetPayload,
  PreviewSetResultPayload,
  PreviewToggleItemPayload,
} from '../types';
import { isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, ok, type ParseResult } from './parse-result';
import { parsePreviewTargets } from './preview-targets';

/** `{ tabId }` 단독 payload 공통 파서. */
const parseTabIdOnly = (value: unknown): ParseResult<{ readonly tabId: number }> =>
  isRecord(value) && isInteger(value['tabId']) ? ok({ tabId: value['tabId'] }) : fail();

export const parsePreviewSet = (value: unknown): ParseResult<PreviewSetPayload> => {
  if (
    !isRecord(value) ||
    !isInteger(value['tabId']) ||
    !isNonEmptyString(value['changeId']) ||
    typeof value['cssRule'] !== 'string' ||
    !isRecord(value['targets'])
  ) {
    return fail();
  }
  const scope = ChangeScopeSchema.safeParse(value['targets']['scope']);
  if (!scope.success) {
    return fail();
  }
  const slotSelector = value['targets']['slotSelector'];
  if (slotSelector !== undefined && typeof slotSelector !== 'string') {
    return fail();
  }
  const mountTokens = value['targets']['mountTokens'];
  if (
    mountTokens !== undefined &&
    (!Array.isArray(mountTokens) || !mountTokens.every((token) => typeof token === 'string'))
  ) {
    return fail();
  }
  const targets: PreviewSetPayload['targets'] = {
    scope: scope.data,
    ...(typeof slotSelector === 'string' ? { slotSelector } : {}),
    ...(Array.isArray(mountTokens) ? { mountTokens: mountTokens as string[] } : {}),
  };
  return ok({
    tabId: value['tabId'],
    changeId: value['changeId'],
    cssRule: value['cssRule'],
    ...(typeof value['parentCssRule'] === 'string'
      ? { parentCssRule: value['parentCssRule'] }
      : {}),
    targets,
  });
};

export const parsePreviewSetResult = (value: unknown): ParseResult<PreviewSetResultPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['changeId']) ||
    !isInteger(value['marked']) ||
    value['marked'] < 0 ||
    typeof value['detached'] !== 'boolean'
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    changeId: value['changeId'],
    marked: value['marked'],
    detached: value['detached'],
  });
};

export const parsePreviewToggleItem = (value: unknown): ParseResult<PreviewToggleItemPayload> =>
  isRecord(value) &&
  isInteger(value['tabId']) &&
  isNonEmptyString(value['changeId']) &&
  typeof value['enabled'] === 'boolean'
    ? ok({ tabId: value['tabId'], changeId: value['changeId'], enabled: value['enabled'] })
    : fail();

export const parsePreviewRemoveItem = (value: unknown): ParseResult<PreviewRemoveItemPayload> =>
  isRecord(value) && isInteger(value['tabId']) && isNonEmptyString(value['changeId'])
    ? ok({ tabId: value['tabId'], changeId: value['changeId'] })
    : fail();

export const parsePreviewResetTab = (value: unknown): ParseResult<PreviewResetTabPayload> => {
  if (
    !isRecord(value) ||
    !isInteger(value['tabId']) ||
    !Array.isArray(value['changeIds']) ||
    !value['changeIds'].every((id) => typeof id === 'string')
  ) {
    return fail();
  }
  return ok({ tabId: value['tabId'], changeIds: value['changeIds'] as string[] });
};

export const parsePreviewRekey = (value: unknown): ParseResult<PreviewRekeyPayload> =>
  isRecord(value) &&
  isInteger(value['tabId']) &&
  isNonEmptyString(value['fromId']) &&
  isNonEmptyString(value['toId'])
    ? ok({ tabId: value['tabId'], fromId: value['fromId'], toId: value['toId'] })
    : fail();

export const parsePreviewClear: (value: unknown) => ParseResult<PreviewClearPayload> =
  parseTabIdOnly;

export const parseAgentPreviewSet = (value: unknown): ParseResult<AgentPreviewSetPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['previewId']) ||
    !isNonEmptyString(value['variantId']) ||
    !Array.isArray(value['patches'])
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const patches: AgentPreviewPatch[] = [];
  for (const rawPatch of value['patches']) {
    if (!isRecord(rawPatch)) {
      return fail();
    }
    const parsedPatch = PreviewPatchSchema.safeParse(rawPatch);
    if (!parsedPatch.success) {
      return fail();
    }
    const rawResolved = rawPatch['resolvedTargets'];
    if (rawResolved !== undefined) {
      const parsedTargets = parsePreviewTargets(rawResolved);
      if (!parsedTargets.ok) {
        return fail();
      }
      patches.push({ ...parsedPatch.data, resolvedTargets: parsedTargets.value });
    } else {
      patches.push(parsedPatch.data);
    }
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    previewId: value['previewId'],
    variantId: value['variantId'],
    patches,
  });
};

export const parseAgentPreviewClear = (value: unknown): ParseResult<AgentPreviewClearPayload> => {
  if (!isRecord(value)) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const previewId = value['previewId'];
  if (previewId !== undefined && !isNonEmptyString(previewId)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    ...(typeof previewId === 'string' ? { previewId } : {}),
  });
};

export const parseAgentPreviewResult = (value: unknown): ParseResult<AgentPreviewResultPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['previewId']) ||
    !isNonEmptyString(value['variantId']) ||
    !isInteger(value['matchedCount']) ||
    value['matchedCount'] < 0 ||
    !Array.isArray(value['unmatchedTargets']) ||
    !value['unmatchedTargets'].every((target) => typeof target === 'string')
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const truncatedCount = value['truncatedCount'];
  if (truncatedCount !== undefined && (!isInteger(truncatedCount) || truncatedCount < 0)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    previewId: value['previewId'],
    variantId: value['variantId'],
    matchedCount: value['matchedCount'],
    unmatchedTargets: value['unmatchedTargets'] as string[],
    ...(isInteger(truncatedCount) ? { truncatedCount } : {}),
  });
};
