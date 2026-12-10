import type { ColorScheme, Layer3DSnapshot } from '@csspicker/shared';
import {
  ChangeScopeSchema,
  ColorSchemeSchema,
  CssVariableEntrySchema,
  HoverPinModeSchema,
  Layer3DSnapshotSchema,
  Layer3DViewStateSchema,
  LayerRectSchema,
  ReactTargetSchema,
} from '@csspicker/shared';
import {
  EDIT_CONTEXT_ERROR_CODES,
  PREVIEW_VIEWPORTS,
  type Capture3DSnapshotPayload,
  DETACHED_3D_WINDOW_STATUSES,
  type Detached3DWindowStatusPayload,
  type Detached3DWindowTargetPayload,
  type EditContextBridgeRequest,
  type EditContextErrorCode,
  type EditContextErrorResult,
  type EditContextRequestPayload,
  type EditContextResult,
  type Highlight2DNodePayload,
  type Layer3DWindowSelectedPayload,
  type LayerStackItem,
  type LayerStackRequestPayload,
  type LayerStackResultPayload,
  type NodePropsEntry,
  type NodePropsEntryKind,
  type NodePropsInclude,
  type NodePropsRequestPayload,
  type NodePropsResultPayload,
  type OpenDetached3DWindowPayload,
  type OverlayPickModePayload,
  type PickStatePayload,
  type PrepareCapturePayload,
  type PreviewClearPayload,
  type PreviewEmulationResult,
  type PreviewRemoveItemPayload,
  type PreviewRekeyPayload,
  type PreviewResetTabPayload,
  type PreviewSetPayload,
  type PreviewSetResultPayload,
  type PreviewToggleItemPayload,
  type PreviewViewport,
  type RestoreAfterCapturePayload,
  type SetHoverPinPayload,
  type SetHoverPinResult,
  type SetPreviewEmulationPayload,
  type Snapshot3DResultPayload,
  type SnapshotDirtyPayload,
  type SnapshotNodeRef,
  type TabNavigatedPayload,
} from './types';
import { parseAndSanitizeCloneBundle } from '../layer-3d/dom-sanitizer';
import { MAX_LAYER_SELECTION_INDEX } from '../pick/layer-selection';
import { isFiniteNumber, isInteger, isNonEmptyString, isRecord } from '../is-record';
import { parseWorkArea } from '../layer-3d/window-bounds';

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

const isSnapshotNodeRef = (value: unknown): value is SnapshotNodeRef =>
  isRecord(value) && isNonEmptyString(value['snapshotId']) && isNonEmptyString(value['nodeId']);

export const parseOverlayPickMode = (value: unknown): ParseResult<OverlayPickModePayload> => {
  if (!isRecord(value) || !isInteger(value['tabId']) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  return ok({ tabId: value['tabId'], enabled: value['enabled'] });
};

export const parsePickState = (value: unknown): ParseResult<PickStatePayload> => {
  if (!isRecord(value) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    enabled: value['enabled'],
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
  const point = value['point'];
  if (point !== undefined && !isPoint(point)) {
    return fail();
  }
  const snapshotNode = value['snapshotNode'];
  if (snapshotNode !== undefined && !isSnapshotNodeRef(snapshotNode)) {
    return fail();
  }
  return ok({
    pickId: value['pickId'],
    ...(layerIndex === undefined ? {} : { layerIndex }),
    ...(isPoint(point) ? { point: { x: point.x, y: point.y } } : {}),
    ...(isSnapshotNodeRef(snapshotNode)
      ? { snapshotNode: { snapshotId: snapshotNode.snapshotId, nodeId: snapshotNode.nodeId } }
      : {}),
  });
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
  const snapshotNode = value['snapshotNode'];
  if (snapshotNode !== undefined && !isSnapshotNodeRef(snapshotNode)) {
    return fail();
  }
  if (!isPoint(point) && !isSnapshotNodeRef(snapshotNode)) {
    return fail();
  }
  const layerIndex = layerIndexOf(value['layerIndex']);
  if (layerIndex === null) {
    return fail();
  }
  if (value['includeTarget'] !== undefined && typeof value['includeTarget'] !== 'boolean') {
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
    ...(isSnapshotNodeRef(snapshotNode)
      ? { snapshotNode: { snapshotId: snapshotNode.snapshotId, nodeId: snapshotNode.nodeId } }
      : {}),
    ...(layerIndex === undefined ? {} : { layerIndex }),
    ...(value['includeTarget'] === true ? { includeTarget: true } : {}),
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

const isCssVariableEntry = (value: unknown): boolean =>
  CssVariableEntrySchema.safeParse(value).success;

/** INT-20261209-152451 — 카탈로그 computed 값 키 상한(전방 호환을 위해 키 화이트리스트는 두지 않는다). */
export const MAX_CATALOG_COMPUTED_KEYS = 16;

const parseCatalogComputed = (value: unknown): Record<string, string> | undefined | null => {
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    return null;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_CATALOG_COMPUTED_KEYS) {
    return null;
  }
  if (!entries.every(([, entryValue]) => typeof entryValue === 'string')) {
    return null;
  }
  return Object.fromEntries(entries) as Record<string, string>;
};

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
  const catalogComputed = parseCatalogComputed(value['catalogComputed']);
  if (catalogComputed === null) {
    return fail();
  }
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
    portalBoundaryIndexes: value['portalBoundaryIndexes'] as number[],
    targetKeySet: value['targetKeySet'] as string[],
    ...(parsedTarget === undefined ? {} : { reactTarget: parsedTarget }),
    ...(parsedRect === undefined ? {} : { rect: parsedRect }),
    ...(catalogComputed === undefined ? {} : { catalogComputed }),
  });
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

export const parseTabNavigated: (value: unknown) => ParseResult<TabNavigatedPayload> =
  parseTabIdOnly;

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

const PREVIEW_EMULATION_ERRORS: readonly string[] = [
  'cdp-conflict',
  'attach-failed',
  'command-failed',
  'detached',
];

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

export const parsePreviewEmulationResult = (
  value: unknown,
): ParseResult<PreviewEmulationResult> => {
  const parsed = parseSetPreviewEmulation(value);
  if (!parsed.ok) {
    return fail();
  }
  const error = (value as Record<string, unknown>)['error'];
  if (error !== undefined && !PREVIEW_EMULATION_ERRORS.includes(error as string)) {
    return fail();
  }
  return ok({
    ...parsed.value,
    ...(typeof error === 'string' ? { error: error as PreviewEmulationResult['error'] } : {}),
  });
};

export const parseCapture3DSnapshot = (value: unknown): ParseResult<Capture3DSnapshotPayload> => {
  if (!isRecord(value) || (value['mode'] !== 'subtree-focus' && value['mode'] !== 'full-page')) {
    return fail();
  }
  const targetPoint = value['targetPoint'];
  const maxDepth = value['maxDepth'];
  const maxNodes = value['maxNodes'];
  if (targetPoint !== undefined && !isPoint(targetPoint)) {
    return fail();
  }
  if (maxDepth !== undefined && !isInteger(maxDepth)) {
    return fail();
  }
  if (maxNodes !== undefined && !isInteger(maxNodes)) {
    return fail();
  }
  return ok({
    mode: value['mode'],
    ...(isPoint(targetPoint) ? { targetPoint: { x: targetPoint.x, y: targetPoint.y } } : {}),
    ...(isInteger(maxDepth) ? { maxDepth } : {}),
    ...(isInteger(maxNodes) ? { maxNodes } : {}),
  });
};

const SNAPSHOT_CAPTURE_ERRORS: readonly string[] = [
  'capture-failed',
  'quota',
  'unsupported',
  'target-tab-not-active',
  'permission-expired',
];

export const parseSnapshot3DResult = (
  value: unknown,
  expectedOrigin?: string,
): ParseResult<Snapshot3DResultPayload> => {
  if (!isRecord(value)) {
    return fail();
  }
  const snapshot = Layer3DSnapshotSchema.safeParse(value['snapshot']);
  if (!snapshot.success) {
    return fail();
  }
  const error = value['baseScreenshotError'];
  if (error !== undefined && !SNAPSHOT_CAPTURE_ERRORS.includes(error as string)) {
    return fail();
  }
  const snapshotId = isNonEmptyString(value['snapshotId']) ? value['snapshotId'] : undefined;
  // INT-20261209-165953 FR-01 — 원 오류 요약은 1~160자 문자열만 수용하고 그 외 값은 버린다(fail 아님).
  const rawDetail = value['baseScreenshotErrorDetail'];
  const errorDetail =
    typeof rawDetail === 'string' && rawDetail.length >= 1 && rawDetail.length <= 160
      ? rawDetail
      : undefined;
  const cloneBundle =
    value['cloneBundle'] === undefined
      ? undefined
      : (parseAndSanitizeCloneBundle(value['cloneBundle'], expectedOrigin) ?? undefined);
  return ok({
    snapshot: snapshot.data,
    ...(snapshotId === undefined ? {} : { snapshotId }),
    ...(cloneBundle === undefined ? {} : { cloneBundle }),
    ...(typeof error === 'string'
      ? { baseScreenshotError: error as Snapshot3DResultPayload['baseScreenshotError'] }
      : {}),
    ...(errorDetail === undefined ? {} : { baseScreenshotErrorDetail: errorDetail }),
  });
};

export const parsePrepareCapture: (value: unknown) => ParseResult<PrepareCapturePayload> =
  parseTabIdOnly;

export const parseRestoreAfterCapture: (value: unknown) => ParseResult<RestoreAfterCapturePayload> =
  parseTabIdOnly;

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

export const parseSnapshotDirty = (value: unknown): ParseResult<SnapshotDirtyPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const reason = value['reason'];
  if (reason !== 'css-edit-rect-changed' && reason !== 'scroll' && reason !== 'resize') {
    return fail();
  }
  return ok({ tabId: value['tabId'], reason });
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

// INT-20261206-005147 — 별도 3D 창 제어 메시지 파서. tabId 는 양의 정수만 허용한다(E-09).

const isPositiveInteger = (value: unknown): value is number => isInteger(value) && value > 0;

export const parseOpenDetached3DWindow = (
  value: unknown,
): ParseResult<OpenDetached3DWindowPayload> => {
  if (!isRecord(value) || !isPositiveInteger(value['tabId'])) {
    return fail();
  }
  // workArea 는 보조 정보 — 무효면 폐기하고 SW 폴백(getLastFocused)을 쓴다.
  const workArea = parseWorkArea(value['workArea']);
  const viewState =
    value['initialViewState'] === undefined
      ? undefined
      : Layer3DViewStateSchema.safeParse(value['initialViewState']);
  if (viewState !== undefined && !viewState.success) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(workArea === null ? {} : { workArea }),
    ...(viewState === undefined ? {} : { initialViewState: viewState.data }),
  });
};

export const parseDetached3DWindowTarget = (
  value: unknown,
): ParseResult<Detached3DWindowTargetPayload> =>
  isRecord(value) && isPositiveInteger(value['tabId']) ? ok({ tabId: value['tabId'] }) : fail();

export const parseDetached3DWindowStatus = (
  value: unknown,
): ParseResult<Detached3DWindowStatusPayload> => {
  if (!isRecord(value) || !isPositiveInteger(value['tabId'])) {
    return fail();
  }
  const status = value['status'];
  if (!(DETACHED_3D_WINDOW_STATUSES as readonly unknown[]).includes(status)) {
    return fail();
  }
  const popupWindowId = value['popupWindowId'];
  const targetWindowId = value['targetWindowId'];
  return ok({
    tabId: value['tabId'],
    status: status as Detached3DWindowStatusPayload['status'],
    ...(isInteger(popupWindowId) ? { popupWindowId } : {}),
    ...(isInteger(targetWindowId) ? { targetWindowId } : {}),
  });
};

export const parseLayer3DWindowSelected = (
  value: unknown,
): ParseResult<Layer3DWindowSelectedPayload> => {
  if (
    !isRecord(value) ||
    !isPositiveInteger(value['tabId']) ||
    !isNonEmptyString(value['nodeId']) ||
    (value['edit'] !== undefined && typeof value['edit'] !== 'boolean') ||
    (value['snapshotId'] !== undefined && !isNonEmptyString(value['snapshotId']))
  ) {
    return fail();
  }
  const snapshot =
    value['snapshot'] === undefined
      ? undefined
      : Layer3DSnapshotSchema.safeParse(value['snapshot']);
  if (snapshot !== undefined && !snapshot.success) {
    return fail();
  }
  const snapshotId = value['snapshotId'];
  // 스크린샷은 편집에 불필요하므로 폐기한다(메모리 최소화).
  let layers: Layer3DSnapshot | undefined;
  if (snapshot !== undefined) {
    const { baseScreenshotDataUrl: _dropped, ...rest } = snapshot.data;
    layers = rest;
  }
  return ok({
    tabId: value['tabId'],
    nodeId: value['nodeId'],
    ...(value['edit'] === true ? { edit: true } : {}),
    ...(isNonEmptyString(snapshotId) ? { snapshotId } : {}),
    ...(layers === undefined ? {} : { snapshot: layers }),
  });
};

// INT-20261210-003123 §6.2 — 선택 노드 1건 props/computed style 요청·응답 검증.
// 필드 리터럴·optional 규칙은 확정 스키마 그대로이며, 실패 시 null 을 돌려 호출부가 폐기한다.

const NODE_PROPS_INCLUDES: readonly string[] = ['props', 'props+style', 'style'];

const NODE_PROPS_ENTRY_KINDS: readonly string[] = [
  'string',
  'number',
  'boolean',
  'null',
  'undefined',
  'function',
  'element',
  'object',
  'array',
  'symbol',
];

const isNodePropsInclude = (value: unknown): value is NodePropsInclude =>
  typeof value === 'string' && NODE_PROPS_INCLUDES.includes(value);

const isNodePropsEntryKind = (value: unknown): value is NodePropsEntryKind =>
  typeof value === 'string' && NODE_PROPS_ENTRY_KINDS.includes(value);

const isNodePropsEntry = (value: unknown): value is NodePropsEntry =>
  isRecord(value) &&
  typeof value['name'] === 'string' &&
  isNodePropsEntryKind(value['kind']) &&
  typeof value['preview'] === 'string' &&
  typeof value['truncated'] === 'boolean';

const parseComputedStyleMap = (
  value: unknown,
): Readonly<Record<string, string>> | undefined | null => {
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    return null;
  }
  const entries = Object.entries(value);
  if (!entries.every(([, entryValue]) => typeof entryValue === 'string')) {
    return null;
  }
  return Object.fromEntries(entries) as Record<string, string>;
};

export const parseNodePropsRequest = (value: unknown): NodePropsRequestPayload | null => {
  if (
    !isRecord(value) ||
    value['type'] !== 'node-props-request' ||
    !isNonEmptyString(value['snapshotId']) ||
    !isNonEmptyString(value['nodeId']) ||
    !isNodePropsInclude(value['include'])
  ) {
    return null;
  }
  return {
    type: 'node-props-request',
    snapshotId: value['snapshotId'],
    nodeId: value['nodeId'],
    include: value['include'],
  };
};

export const parseNodePropsResult = (value: unknown): NodePropsResultPayload | null => {
  if (
    !isRecord(value) ||
    value['type'] !== 'node-props-result' ||
    !isNonEmptyString(value['snapshotId']) ||
    !isNonEmptyString(value['nodeId']) ||
    typeof value['truncated'] !== 'boolean'
  ) {
    return null;
  }
  const rawProps = value['props'];
  if (rawProps !== undefined && (!Array.isArray(rawProps) || !rawProps.every(isNodePropsEntry))) {
    return null;
  }
  const computedStyle = parseComputedStyleMap(value['computedStyle']);
  if (computedStyle === null) {
    return null;
  }
  return {
    type: 'node-props-result',
    snapshotId: value['snapshotId'],
    nodeId: value['nodeId'],
    ...(Array.isArray(rawProps) ? { props: rawProps as NodePropsEntry[] } : {}),
    ...(computedStyle === undefined ? {} : { computedStyle }),
    truncated: value['truncated'],
  };
};
