import type { ColorScheme, StylePreviewContext } from '@csspicker/shared';
import {
  ChangeScopeSchema,
  ColorSchemeSchema,
  CssVariableEntrySchema,
  DocumentTargetSchema,
  DomMoveMutationSchema,
  HoverPinModeSchema,
  LayerRectSchema,
  MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH,
  MAX_PENDING_QUEUE_SIZE,
  PreviewPatchSchema,
  ReactTargetSchema,
  SourceLocationSchema,
  StylePreviewPatchSchema,
  StylePropsSchema,
} from '@csspicker/shared';
import {
  EDIT_CONTEXT_ERROR_CODES,
  INLINE_STYLE_PREVIEW_REASONS,
  PICK_STATE_REASONS,
  PREVIEW_VIEWPORTS,
  STYLE_REFERENCE_FAILURES,
  type AgentPreviewClearPayload,
  type AgentPreviewPatch,
  type AgentPreviewResultPayload,
  type AgentPreviewSetPayload,
  type AuthoredDeclaration,
  type DomMoveClearHistoryPayload,
  type DomMoveCommittedPayload,
  type DomMoveHistoryUpdatedPayload,
  type DomMoveModeSetPayload,
  type DomMoveModeStatePayload,
  type DomMoveRedoPayload,
  type DomMoveResolveRequestPayload,
  type DomMoveResolveResultPayload,
  type DomMoveRevertItemPayload,
  type DomMoveUndoPayload,
  type EditContextBridgeRequest,
  type EditContextErrorCode,
  type EditContextErrorResult,
  type EditContextRequestPayload,
  type EditContextResult,
  type Highlight2DNodePayload,
  type InlineStyleLayoutResult,
  type LayoutStateResultPayload,
  type ConditionalLayout,
  type SavedLayout,
  type InlineStyleLlmResult,
  type InlineStylePreviewClearPayload,
  type InlineStylePreviewResultPayload,
  type InlineStylePreviewSetPayload,
  type LayerStackItem,
  type LayerStackRequestPayload,
  type LayerStackResultPayload,
  type OverlayPickModePayload,
  type PickStatePayload,
  type PickStateReason,
  type PreviewClearPayload,
  type PreviewRemoveItemPayload,
  type PreviewRekeyPayload,
  type PreviewResetTabPayload,
  type PreviewSetPayload,
  type PreviewSetResultPayload,
  type PreviewToggleItemPayload,
  type PreviewViewport,
  type SetHoverPinPayload,
  type StylePreviewContextRequestPayload,
  type StylePreviewContextResultPayload,
  type StyleReferenceFailure,
  type StyleReferenceResultPayload,
  type SetHoverPinResult,
  type SetPreviewEmulationPayload,
} from './types';
import type { TokenColor } from '../preview/token-color';
import type { ComputedDeclaration } from '../diff/baseline';
import type { LayoutAnswers, LayoutIntent } from '../layout/layout-intent';
import { MAX_LAYER_SELECTION_INDEX } from '../pick/layer-selection';
import { isFiniteNumber, isInteger, isNonEmptyString, isRecord } from '../is-record';

// spec §6.4 — 수신 payload 검증. extension 은 zod 를 직접 resolve 하지 못하므로(의존성 없음)
// @csspicker/shared 의 zod 스키마를 재사용하고, 나머지 필드는 수기 타입가드로 검사한다.
// 검증 실패 payload 는 호출부에서 폐기하며 로그를 남기지 않는다(토큰 비노출).

export type ParseResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false };

const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
const fail = <T>(): ParseResult<T> => ({ ok: false });

const isOptionalInteger = (value: unknown): value is number | undefined =>
  value === undefined || isInteger(value);

/** `{ tabId }` 단독 payload 공통 파서. */
const parseTabIdOnly = (value: unknown): ParseResult<{ readonly tabId: number }> =>
  isRecord(value) && isInteger(value['tabId']) ? ok({ tabId: value['tabId'] }) : fail();

const isPoint = (value: unknown): value is { readonly x: number; readonly y: number } =>
  isRecord(value) && isFiniteNumber(value['x']) && isFiniteNumber(value['y']);

const isPropertyList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every(isNonEmptyString);

export const parseOverlayPickMode = (value: unknown): ParseResult<OverlayPickModePayload> => {
  if (!isRecord(value) || !isInteger(value['tabId']) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const base = { tabId: value['tabId'], enabled: value['enabled'] };
  if (value['purpose'] !== 'reference') {
    return ok(base);
  }
  const fields = parseInlineTargetFields(value);
  const edited = value['edited'];
  if (!fields.ok || (edited !== undefined && !isPropertyList(edited))) {
    return fail();
  }
  return ok({
    ...base,
    ...fields.value,
    purpose: 'reference',
    ...(edited === undefined ? {} : { edited }),
  });
};

const isPickStateReason = (value: unknown): value is PickStateReason =>
  typeof value === 'string' && (PICK_STATE_REASONS as readonly string[]).includes(value);

export const parsePickState = (value: unknown): ParseResult<PickStatePayload> => {
  if (!isRecord(value) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const reason = value['reason'];
  if (reason !== undefined && !isPickStateReason(reason)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    enabled: value['enabled'],
    ...(reason === undefined ? {} : { reason }),
  });
};

const layerIndexOf = (value: unknown): number | undefined | null => {
  if (value === undefined) {
    return undefined;
  }
  return isInteger(value) && value >= 0 && value < MAX_LAYER_SELECTION_INDEX ? value : null;
};

export const parseEditContextRequest = (value: unknown): ParseResult<EditContextRequestPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['pickId'])) {
    return fail();
  }
  const layerIndex = layerIndexOf(value['layerIndex']);
  if (layerIndex === null) {
    return fail();
  }
  return ok({ pickId: value['pickId'], ...(layerIndex === undefined ? {} : { layerIndex }) });
};

export const parseEditContextBridgeRequest = (
  value: unknown,
): ParseResult<EditContextBridgeRequest> => {
  if (!isRecord(value) || !isNonEmptyString(value['pickId'])) {
    return fail();
  }
  const point = value['point'];
  if (point !== undefined && !isPoint(point)) {
    return fail();
  }
  if (!isPoint(point)) {
    return fail();
  }
  const layerIndex = layerIndexOf(value['layerIndex']);
  if (layerIndex === null) {
    return fail();
  }
  if (
    value['fromLayerSelection'] !== undefined &&
    typeof value['fromLayerSelection'] !== 'boolean'
  ) {
    return fail();
  }
  const request: EditContextBridgeRequest = {
    pickId: value['pickId'],
    ...(isPoint(point) ? { point: { x: point.x, y: point.y } } : {}),
    ...(layerIndex === undefined ? {} : { layerIndex }),
    ...(value['fromLayerSelection'] === true ? { fromLayerSelection: true } : {}),
  };
  const reactTarget = value['reactTarget'];
  if (reactTarget !== undefined) {
    return ok({ ...request, reactTarget: reactTarget as EditContextBridgeRequest['reactTarget'] });
  }
  return ok(request);
};

const isAuthoredDeclaration = (
  value: unknown,
): value is {
  property: string;
  before: string | null;
  beforeComputed: string;
  matchedToken?: string;
  resolvedTokenValue?: string;
} =>
  isRecord(value) &&
  isNonEmptyString(value['property']) &&
  (value['before'] === null || typeof value['before'] === 'string') &&
  typeof value['beforeComputed'] === 'string' &&
  (value['matchedToken'] === undefined || typeof value['matchedToken'] === 'string') &&
  (value['resolvedTokenValue'] === undefined || typeof value['resolvedTokenValue'] === 'string');

const isComputedList = (value: unknown): value is readonly ComputedDeclaration[] =>
  Array.isArray(value) &&
  value.every(
    (entry) =>
      isRecord(entry) &&
      typeof entry['property'] === 'string' &&
      typeof entry['beforeComputed'] === 'string',
  );

const isCssVariableEntry = (value: unknown): boolean =>
  CssVariableEntrySchema.safeParse(value).success;

export const parseEditContextResult = (value: unknown): ParseResult<EditContextResult> => {
  if (!isRecord(value)) {
    return fail();
  }
  if (
    !isNonEmptyString(value['pickId']) ||
    !isInteger(value['viewportWidth']) ||
    value['viewportWidth'] < 1 ||
    !isFiniteNumber(value['rootFontSizePx']) ||
    value['rootFontSizePx'] <= 0 ||
    (!isInteger(value['instanceCount']) && value['instanceCount'] !== null) ||
    typeof value['instanceCountTruncated'] !== 'boolean' ||
    !Array.isArray(value['cssVariables']) ||
    !Array.isArray(value['authored']) ||
    !Array.isArray(value['portalBoundaryIndexes']) ||
    !Array.isArray(value['targetKeySet'])
  ) {
    return fail();
  }
  const colorScheme = ColorSchemeSchema.safeParse(value['colorScheme']);
  if (!colorScheme.success) {
    return fail();
  }
  if (!value['cssVariables'].every(isCssVariableEntry)) {
    return fail();
  }
  if (!value['authored'].every(isAuthoredDeclaration)) {
    return fail();
  }
  if (!value['portalBoundaryIndexes'].every(isInteger)) {
    return fail();
  }
  if (!value['targetKeySet'].every((token) => typeof token === 'string')) {
    return fail();
  }
  const reactTarget = value['reactTarget'];
  let parsedTarget: EditContextResult['reactTarget'];
  if (reactTarget !== undefined) {
    const target = ReactTargetSchema.safeParse(reactTarget);
    if (!target.success) {
      return fail();
    }
    parsedTarget = target.data;
  }
  const rect = value['rect'];
  let parsedRect: EditContextResult['rect'];
  if (rect !== undefined) {
    const validatedRect = LayerRectSchema.safeParse(rect);
    if (!validatedRect.success) {
      return fail();
    }
    parsedRect = validatedRect.data;
  }
  const viewportHeight = value['viewportHeight'];
  if (viewportHeight !== undefined && (!isInteger(viewportHeight) || viewportHeight < 1)) {
    return fail();
  }
  // E-7 — styleProps 형식 위반은 그 키만 버리고 결과 전체는 유지한다.
  const styleProps = value['styleProps'];
  const parsedStyleProps =
    styleProps === undefined ? undefined : StylePropsSchema.safeParse(styleProps);
  const parent = parseContextParent(value['parent']);
  return ok({
    pickId: value['pickId'],
    viewportWidth: value['viewportWidth'],
    ...(viewportHeight === undefined ? {} : { viewportHeight }),
    colorScheme: colorScheme.data,
    rootFontSizePx: value['rootFontSizePx'],
    cssVariables: value['cssVariables'] as EditContextResult['cssVariables'],
    instanceCount: value['instanceCount'] as number | null,
    instanceCountTruncated: value['instanceCountTruncated'],
    authored: value['authored'] as EditContextResult['authored'],
    ...(isComputedList(value['computed']) ? { computed: value['computed'] } : {}),
    portalBoundaryIndexes: value['portalBoundaryIndexes'] as number[],
    targetKeySet: value['targetKeySet'] as string[],
    ...(parsedTarget === undefined ? {} : { reactTarget: parsedTarget }),
    ...(parsedRect === undefined ? {} : { rect: parsedRect }),
    ...(parsedStyleProps?.success === true ? { styleProps: parsedStyleProps.data } : {}),
    ...(parent === undefined ? {} : { parent }),
  });
};

/** 부모 정보가 잘못돼도 선택 요소의 편집은 계속한다. */
const parseContextParent = (value: unknown): EditContextResult['parent'] => {
  if (!isRecord(value) || !Array.isArray(value['authored'])) {
    return undefined;
  }
  const reactTarget = ReactTargetSchema.safeParse(value['reactTarget']);
  const documentTarget = DocumentTargetSchema.optional().safeParse(value['documentTarget']);
  if (
    !reactTarget.success ||
    !documentTarget.success ||
    !value['authored'].every(isAuthoredDeclaration) ||
    !isComputedList(value['computed'])
  ) {
    return undefined;
  }
  return {
    reactTarget: reactTarget.data,
    ...(documentTarget.data === undefined ? {} : { documentTarget: documentTarget.data }),
    authored: value['authored'] as AuthoredDeclaration[],
    computed: value['computed'],
  };
};

const isEditContextErrorCode = (value: unknown): value is EditContextErrorCode =>
  typeof value === 'string' && (EDIT_CONTEXT_ERROR_CODES as readonly string[]).includes(value);

export const parseEditContextErrorResult = (
  value: unknown,
): ParseResult<EditContextErrorResult> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['pickId']) ||
    value['ok'] !== false ||
    !isEditContextErrorCode(value['error'])
  ) {
    return fail();
  }
  return ok({
    pickId: value['pickId'],
    ok: false,
    error: value['error'],
  });
};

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

const parsePreviewTargets = (value: unknown): ParseResult<PreviewSetPayload['targets']> => {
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

const isInlineStylePreviewReason = (
  value: unknown,
): value is (typeof INLINE_STYLE_PREVIEW_REASONS)[number] =>
  typeof value === 'string' && (INLINE_STYLE_PREVIEW_REASONS as readonly string[]).includes(value);

/** 같은 창의 패널이 만들고, 적용할 값은 적용 직전에 다시 검증한다. */
const isLayoutLayer = (value: Record<string, unknown>): boolean =>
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

const parseInlineTargetFields = (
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

export const parseSetHoverPin = (value: unknown): ParseResult<SetHoverPinPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId']) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const mode = HoverPinModeSchema.safeParse(value['mode']);
  if (!mode.success) {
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
    tabId: value['tabId'],
    enabled: value['enabled'],
    mode: mode.data,
    ...(Array.isArray(mountTokens) ? { mountTokens: mountTokens as string[] } : {}),
  });
};

const FALLBACK_REASONS: readonly string[] = [
  'attach-failed',
  'cdp-conflict',
  'selector-not-found',
  'debugger-detached',
  'unavailable',
];

export const parseSetHoverPinResult = (value: unknown): ParseResult<SetHoverPinResult> => {
  if (!isRecord(value)) {
    return fail();
  }
  const appliedMode = HoverPinModeSchema.safeParse(value['appliedMode']);
  if (!appliedMode.success) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const fallbackReason = value['fallbackReason'];
  if (fallbackReason !== undefined && !FALLBACK_REASONS.includes(fallbackReason as string)) {
    return fail();
  }
  const blockedCount = value['blockedCount'];
  if (blockedCount !== undefined && (!isInteger(blockedCount) || blockedCount < 0)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    appliedMode: appliedMode.data,
    ...(typeof fallbackReason === 'string'
      ? { fallbackReason: fallbackReason as SetHoverPinResult['fallbackReason'] }
      : {}),
    ...(isInteger(blockedCount) ? { blockedCount } : {}),
  });
};

const parsePreviewColorScheme = (value: unknown): ParseResult<ColorScheme | null> => {
  if (value === null) {
    return ok(null);
  }
  const colorScheme = ColorSchemeSchema.safeParse(value);
  return colorScheme.success ? ok(colorScheme.data) : fail();
};

const isPreviewViewport = (value: unknown): value is PreviewViewport =>
  typeof value === 'string' && (PREVIEW_VIEWPORTS as readonly string[]).includes(value);

export const parseSetPreviewEmulation = (
  value: unknown,
): ParseResult<SetPreviewEmulationPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const colorScheme = parsePreviewColorScheme(value['colorScheme']);
  if (!colorScheme.ok) {
    return fail();
  }
  const viewport = value['viewport'];
  if (!isPreviewViewport(viewport)) {
    return fail();
  }
  return ok({ tabId: value['tabId'], colorScheme: colorScheme.value, viewport });
};

export const parseHighlight2DNode = (value: unknown): ParseResult<Highlight2DNodePayload> => {
  if (
    !isRecord(value) ||
    !isInteger(value['tabId']) ||
    (value['nodeId'] !== null && typeof value['nodeId'] !== 'string')
  ) {
    return fail();
  }
  if (value['rect'] !== undefined) {
    const rect = LayerRectSchema.safeParse(value['rect']);
    if (!rect.success) {
      return fail();
    }
    return ok({ tabId: value['tabId'], nodeId: value['nodeId'], rect: rect.data });
  }
  return ok({ tabId: value['tabId'], nodeId: value['nodeId'] });
};

export const MAX_LAYER_STACK_ITEMS = 64;
export const MAX_COMPONENT_NAME_LENGTH = 128;

export const parseLayerStackRequest = (value: unknown): ParseResult<LayerStackRequestPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['requestId']) ||
    !isFiniteNumber(value['x']) ||
    !isFiniteNumber(value['y'])
  ) {
    return fail();
  }
  return ok({
    requestId: value['requestId'],
    x: value['x'],
    y: value['y'],
  });
};

export const parseLayerStackResult = (value: unknown): ParseResult<LayerStackResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['requestId']) || !Array.isArray(value['items'])) {
    return fail();
  }
  const rawItems = value['items'].slice(0, MAX_LAYER_STACK_ITEMS);
  const items: LayerStackItem[] = [];
  for (const entry of rawItems) {
    if (!isRecord(entry)) {
      continue;
    }
    const index = entry['index'];
    if (!isInteger(index) || index < 0 || index >= MAX_LAYER_STACK_ITEMS) {
      continue;
    }
    const rawName = entry['componentName'];
    if (typeof rawName === 'string' && rawName.length > 0) {
      const componentName =
        rawName.length > MAX_COMPONENT_NAME_LENGTH
          ? rawName.slice(0, MAX_COMPONENT_NAME_LENGTH)
          : rawName;
      items.push({ index, componentName });
    } else {
      items.push({ index });
    }
  }
  return ok({
    requestId: value['requestId'],
    items,
  });
};

export const parseDomMoveModeSet = (value: unknown): ParseResult<DomMoveModeSetPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId']) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  return ok({ tabId: value['tabId'], enabled: value['enabled'] });
};

export const parseDomMoveModeState = (value: unknown): ParseResult<DomMoveModeStatePayload> => {
  if (!isRecord(value) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const reason = value['reason'];
  if (reason !== undefined && !isPickStateReason(reason)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    enabled: value['enabled'],
    ...(reason === undefined ? {} : { reason }),
  });
};

export const parseDomMoveUndo = (value: unknown): ParseResult<DomMoveUndoPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const entryId = value['entryId'];
  if (entryId !== undefined && !isNonEmptyString(entryId)) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof entryId === 'string' ? { entryId } : {}),
  });
};

export const parseDomMoveRedo = (value: unknown): ParseResult<DomMoveRedoPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const entryId = value['entryId'];
  if (entryId !== undefined && !isNonEmptyString(entryId)) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof entryId === 'string' ? { entryId } : {}),
  });
};

export const parseDomMoveRevertItem = (value: unknown): ParseResult<DomMoveRevertItemPayload> =>
  isRecord(value) && isInteger(value['tabId']) && isNonEmptyString(value['moveId'])
    ? ok({ tabId: value['tabId'], moveId: value['moveId'] })
    : fail();

export const parseDomMoveClearHistory = (
  value: unknown,
): ParseResult<DomMoveClearHistoryPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const revert = value['revert'];
  if (revert !== undefined && typeof revert !== 'boolean') {
    return fail();
  }
  const expectedMoveIds = value['expectedMoveIds'];
  if (
    expectedMoveIds !== undefined &&
    (!Array.isArray(expectedMoveIds) ||
      expectedMoveIds.length > MAX_PENDING_QUEUE_SIZE ||
      !expectedMoveIds.every(isNonEmptyString))
  ) {
    return fail();
  }
  const keepMoveIds = value['keepMoveIds'];
  if (
    keepMoveIds !== undefined &&
    (!Array.isArray(keepMoveIds) ||
      keepMoveIds.length > MAX_PENDING_QUEUE_SIZE ||
      !keepMoveIds.every(isNonEmptyString))
  ) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof revert === 'boolean' ? { revert } : {}),
    ...(Array.isArray(expectedMoveIds) ? { expectedMoveIds: [...expectedMoveIds] } : {}),
    ...(Array.isArray(keepMoveIds) ? { keepMoveIds: [...keepMoveIds] } : {}),
  });
};

export const parseDomMoveCommitted = (value: unknown): ParseResult<DomMoveCommittedPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['moveId']) ||
    typeof value['pageUrl'] !== 'string' ||
    typeof value['title'] !== 'string' ||
    !isRecord(value['historyCounts'])
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const undoCount = value['historyCounts']['undoCount'];
  const redoCount = value['historyCounts']['redoCount'];
  if (!isInteger(undoCount) || undoCount < 0 || !isInteger(redoCount) || redoCount < 0) {
    return fail();
  }
  const undone = value['undone'];
  if (undone !== undefined && typeof undone !== 'boolean') {
    return fail();
  }
  const mutation = DomMoveMutationSchema.safeParse(value['mutation']);
  if (!mutation.success) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    moveId: value['moveId'],
    mutation: mutation.data,
    pageUrl: value['pageUrl'],
    title: value['title'],
    historyCounts: { undoCount, redoCount },
    ...(typeof undone === 'boolean' ? { undone } : {}),
  });
};

export const parseDomMoveHistoryUpdated = (
  value: unknown,
): ParseResult<DomMoveHistoryUpdatedPayload> => {
  if (
    !isRecord(value) ||
    !isInteger(value['undoCount']) ||
    value['undoCount'] < 0 ||
    !isInteger(value['redoCount']) ||
    value['redoCount'] < 0
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const revertedMoveId = value['revertedMoveId'];
  if (revertedMoveId !== undefined && !isNonEmptyString(revertedMoveId)) {
    return fail();
  }
  const reappliedMoveId = value['reappliedMoveId'];
  if (reappliedMoveId !== undefined && !isNonEmptyString(reappliedMoveId)) {
    return fail();
  }
  const warning = value['warning'];
  if (warning !== undefined && typeof warning !== 'string') {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    undoCount: value['undoCount'],
    redoCount: value['redoCount'],
    ...(typeof revertedMoveId === 'string' ? { revertedMoveId } : {}),
    ...(typeof reappliedMoveId === 'string' ? { reappliedMoveId } : {}),
    ...(typeof warning === 'string' ? { warning } : {}),
  });
};

export const parseDomMoveResolveRequest = (
  value: unknown,
): ParseResult<DomMoveResolveRequestPayload> =>
  isRecord(value) && isNonEmptyString(value['moveId']) ? ok({ moveId: value['moveId'] }) : fail();

export const parseDomMoveResolveResult = (
  value: unknown,
): ParseResult<DomMoveResolveResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['moveId'])) {
    return fail();
  }
  let movedElementSource: DomMoveResolveResultPayload['movedElementSource'] = null;
  if (value['movedElementSource'] !== null) {
    const parsed = SourceLocationSchema.safeParse(value['movedElementSource']);
    if (!parsed.success) {
      return fail();
    }
    movedElementSource = parsed.data;
  }
  let referenceElementSource: DomMoveResolveResultPayload['referenceElementSource'] = null;
  if (value['referenceElementSource'] !== null) {
    const parsed = SourceLocationSchema.safeParse(value['referenceElementSource']);
    if (!parsed.success) {
      return fail();
    }
    referenceElementSource = parsed.data;
  }
  let movedReactTarget: DomMoveResolveResultPayload['movedReactTarget'];
  if (value['movedReactTarget'] !== undefined) {
    const parsed = ReactTargetSchema.safeParse(value['movedReactTarget']);
    if (!parsed.success) {
      return fail();
    }
    movedReactTarget = parsed.data;
  }
  let referenceReactTarget: DomMoveResolveResultPayload['referenceReactTarget'];
  if (value['referenceReactTarget'] !== undefined) {
    const parsed = ReactTargetSchema.safeParse(value['referenceReactTarget']);
    if (!parsed.success) {
      return fail();
    }
    referenceReactTarget = parsed.data;
  }
  const rawHint = value['listKeyHint'];
  if (
    rawHint !== undefined &&
    (typeof rawHint !== 'string' ||
      rawHint.length === 0 ||
      rawHint.length > MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH)
  ) {
    return fail();
  }
  return ok({
    moveId: value['moveId'],
    movedElementSource,
    referenceElementSource,
    ...(movedReactTarget === undefined ? {} : { movedReactTarget }),
    ...(referenceReactTarget === undefined ? {} : { referenceReactTarget }),
    ...(typeof rawHint === 'string' ? { listKeyHint: rawHint } : {}),
  });
};
