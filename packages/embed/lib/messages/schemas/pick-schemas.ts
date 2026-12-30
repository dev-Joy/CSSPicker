import {
  ColorSchemeSchema,
  CssVariableEntrySchema,
  DocumentTargetSchema,
  LayerRectSchema,
  ReactTargetSchema,
  StylePropsSchema,
} from '@csspicker/shared';
import {
  EDIT_CONTEXT_ERROR_CODES,
  type AuthoredDeclaration,
  type EditContextBridgeRequest,
  type EditContextErrorCode,
  type EditContextErrorResult,
  type EditContextRequestPayload,
  type EditContextResult,
  type OverlayPickModePayload,
  type PickStatePayload,
} from '../types';
import type { ComputedDeclaration } from '../../diff/baseline';
import { MAX_LAYER_SELECTION_INDEX } from '../../pick/layer-selection';
import { isFiniteNumber, isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, isPickStateReason, ok, type ParseResult } from './parse-result';
import { parseInlineTargetFields } from './preview-targets';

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
