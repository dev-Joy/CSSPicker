import type { StylePreviewContext } from '@csspicker/shared';
import { StylePreviewPatchSchema } from '@csspicker/shared';
import {
  INLINE_STYLE_PREVIEW_REASONS,
  STYLE_REFERENCE_FAILURES,
  type ConditionalLayout,
  type InlineStyleLayoutResult,
  type InlineStyleLlmResult,
  type InlineStylePreviewClearPayload,
  type InlineStylePreviewResultPayload,
  type InlineStylePreviewSetPayload,
  type LayoutStateResultPayload,
  type StylePreviewContextRequestPayload,
  type StylePreviewContextResultPayload,
  type StyleReferenceFailure,
  type StyleReferenceResultPayload,
} from '../types';
import type { TokenColor } from '../../preview/token-color';
import type { LayoutAnswers, LayoutIntent } from '../../layout/layout-intent';
import { isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, ok, type ParseResult } from './parse-result';
import { isLayoutLayer, parseInlineTargetFields } from './preview-targets';

const isInlineStylePreviewReason = (
  value: unknown,
): value is (typeof INLINE_STYLE_PREVIEW_REASONS)[number] =>
  typeof value === 'string' && (INLINE_STYLE_PREVIEW_REASONS as readonly string[]).includes(value);

/** 없거나, 모든 항목이 조건에 맞는 객체인 배열인지. */
const isListOf = (
  value: unknown,
  accepts: (entry: Record<string, unknown>) => boolean = () => true,
): boolean =>
  value === undefined ||
  (Array.isArray(value) && value.every((entry) => isRecord(entry) && accepts(entry)));

export const parseInlineStylePreviewSet = (
  value: unknown,
): ParseResult<InlineStylePreviewSetPayload> => {
  if (!isRecord(value) || !Array.isArray(value['declarations'])) {
    return fail();
  }
  const declarations: InlineStylePreviewSetPayload['declarations'][number][] = [];
  for (const entry of value['declarations']) {
    if (
      !isRecord(entry) ||
      !isNonEmptyString(entry['property']) ||
      typeof entry['value'] !== 'string'
    ) {
      return fail();
    }
    declarations.push({ property: entry['property'], value: entry['value'] });
  }
  const fields = parseInlineTargetFields(value);
  const llmPatches = StylePreviewPatchSchema.array().optional().safeParse(value['llmPatches']);
  // 배치 의도는 같은 창의 패널이 만들고, 적용할 값은 적용 직전에 다시 검증한다.
  const { intents, answers, asksFit, stateDeclarations, conditional, savedTransition, tokenNames } =
    value;
  if (
    !isListOf(
      stateDeclarations,
      (entry) =>
        /^(?:hover|focus|active)$/.test(String(entry['state'])) &&
        isListOf(
          entry['declarations'] ?? null,
          (one) => isNonEmptyString(one['property']) && typeof one['value'] === 'string',
        ),
    ) ||
    (savedTransition !== undefined && typeof savedTransition !== 'string') ||
    (tokenNames !== undefined &&
      !(Array.isArray(tokenNames) && tokenNames.every(isNonEmptyString))) ||
    !isListOf(
      conditional,
      ({ intents: asked, under, saved, savedUnder }) =>
        isListOf(asked ?? null) &&
        Array.isArray(under) &&
        under.every(isInteger) &&
        [saved, savedUnder].every((layers) => isListOf(layers ?? null, isLayoutLayer)),
    ) ||
    !fields.ok ||
    !llmPatches.success ||
    (intents !== undefined && !(Array.isArray(intents) && intents.every(isRecord))) ||
    (answers !== undefined && !isRecord(answers))
  ) {
    return fail();
  }
  return ok({
    ...fields.value,
    declarations,
    ...(llmPatches.data === undefined ? {} : { llmPatches: llmPatches.data }),
    ...(intents === undefined ? {} : { intents: intents as unknown as readonly LayoutIntent[] }),
    ...(answers === undefined ? {} : { answers: answers as LayoutAnswers }),
    ...(asksFit === true ? { asksFit } : {}),
    ...(savedTransition === undefined ? {} : { savedTransition }),
    ...(tokenNames === undefined ? {} : { tokenNames }),
    ...(stateDeclarations === undefined
      ? {}
      : {
          stateDeclarations: stateDeclarations as NonNullable<
            InlineStylePreviewSetPayload['stateDeclarations']
          >,
        }),
    ...(conditional === undefined
      ? {}
      : { conditional: conditional as readonly ConditionalLayout[] }),
  });
};

export const parseLayoutStateRequest = (
  value: unknown,
): ParseResult<
  Omit<InlineStylePreviewSetPayload, 'declarations' | 'llmPatches'> & {
    readonly answers: LayoutAnswers;
  }
> => {
  if (!isRecord(value) || !isRecord(value['answers'])) {
    return fail();
  }
  const fields = parseInlineTargetFields(value);
  return fields.ok ? ok({ ...fields.value, answers: value['answers'] as LayoutAnswers }) : fail();
};

/** 본문은 같은 창에서 읽은 값이라 형태만 확인한다. */
export const parseLayoutStateResult = (value: unknown): ParseResult<LayoutStateResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['changeId'])) {
    return fail();
  }
  const { layout } = value;
  return layout === null || (isRecord(layout) && isRecord(layout['blocked']))
    ? ok(value as LayoutStateResultPayload)
    : fail();
};

export const parseStylePreviewContextRequest = (
  value: unknown,
): ParseResult<StylePreviewContextRequestPayload> => {
  if (!isRecord(value) || !isInteger(value['requestSeq'])) {
    return fail();
  }
  const fields = parseInlineTargetFields(value);
  return fields.ok ? ok({ ...fields.value, requestSeq: value['requestSeq'] }) : fail();
};

/** 컨텍스트 본문은 같은 창의 수집기가 만들고 데몬이 스키마로 검증하므로 여기서는 형태만 확인한다. */
export const parseStylePreviewContextResult = (
  value: unknown,
): ParseResult<StylePreviewContextResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['changeId']) || !isInteger(value['requestSeq'])) {
    return fail();
  }
  const base = { changeId: value['changeId'], requestSeq: value['requestSeq'] };
  if (value['ok'] === true && isRecord(value['context'])) {
    return ok({ ...base, ok: true, context: value['context'] as StylePreviewContext });
  }
  const reason = value['reason'];
  if (
    value['ok'] === false &&
    (reason === 'detached' || reason === 'ambiguous' || reason === 'unsupported-target')
  ) {
    return ok({ ...base, ok: false, reason });
  }
  return fail();
};

/** 본문은 같은 창의 수집기가 만들고 전송 전에 공유 스키마로 검증하므로 형태만 확인한다. */
export const parseStyleReferenceResult = (
  value: unknown,
): ParseResult<StyleReferenceResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['changeId'])) {
    return fail();
  }
  const valid =
    value['ok'] === true
      ? isRecord(value['groups']) && isRecord(value['reference'])
      : STYLE_REFERENCE_FAILURES.includes(value['reason'] as StyleReferenceFailure);
  return valid ? ok(value as StyleReferenceResultPayload) : fail();
};

export const parseInlineStylePreviewClear = (
  value: unknown,
): ParseResult<InlineStylePreviewClearPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const changeId = value['changeId'];
  if (changeId !== undefined && !isNonEmptyString(changeId)) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(changeId === undefined ? {} : { changeId }),
  });
};

const LLM_RESULT_COUNTS = ['self', 'parent', 'children', 'droppedCount', 'truncatedChildren'];

const isInlineStyleLlmResult = (value: unknown): value is InlineStyleLlmResult =>
  isRecord(value) &&
  typeof value['parentRejected'] === 'boolean' &&
  LLM_RESULT_COUNTS.every((key) => isInteger(value[key]));

const LAYOUT_RESULT_LISTS = ['declarations', 'parentDeclarations', 'notes', 'failures', 'choices'];

const isLayoutResult = (value: Record<string, unknown>): boolean =>
  LAYOUT_RESULT_LISTS.every((key) => Array.isArray(value[key]));

const isTokenColor = ({ name, value, color, property }: Record<string, unknown>): boolean =>
  isNonEmptyString(name) &&
  (value === null || typeof value === 'string') &&
  [color, property].every((text) => text === undefined || typeof text === 'string');

export const parseInlineStylePreviewResult = (
  value: unknown,
): ParseResult<InlineStylePreviewResultPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['changeId']) ||
    typeof value['applied'] !== 'boolean' ||
    !isInteger(value['appliedCount']) ||
    value['appliedCount'] < 0
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const reason = value['reason'];
  if (reason !== undefined && !isInlineStylePreviewReason(reason)) {
    return fail();
  }
  const requestSeq = value['requestSeq'];
  const llm = value['llm'];
  const { layout, parentChildCount, overflows, conditional, transition, tokens } = value;
  if (
    !isOptionalInteger(requestSeq) ||
    !isOptionalInteger(parentChildCount) ||
    (llm !== undefined && !isInlineStyleLlmResult(llm)) ||
    (layout !== undefined && !(isRecord(layout) && isLayoutResult(layout))) ||
    !isListOf(conditional, isLayoutResult) ||
    !isListOf(tokens, isTokenColor)
  ) {
    return fail();
  }
  const skippedProperties = value['skippedProperties'];
  if (
    skippedProperties !== undefined &&
    !(Array.isArray(skippedProperties) && skippedProperties.every(isNonEmptyString))
  ) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    changeId: value['changeId'],
    applied: value['applied'],
    appliedCount: value['appliedCount'],
    ...(reason === undefined ? {} : { reason }),
    ...(requestSeq === undefined ? {} : { requestSeq }),
    ...(llm === undefined ? {} : { llm }),
    ...(skippedProperties === undefined ? {} : { skippedProperties: [...skippedProperties] }),
    ...(layout === undefined ? {} : { layout: layout as InlineStyleLayoutResult }),
    ...(parentChildCount === undefined ? {} : { parentChildCount }),
    ...(typeof overflows === 'boolean' ? { overflows } : {}),
    ...(typeof transition === 'string' ? { transition } : {}),
    ...(tokens === undefined ? {} : { tokens: tokens as readonly TokenColor[] }),
    ...(conditional === undefined
      ? {}
      : { conditional: conditional as readonly InlineStyleLayoutResult[] }),
  });
};
