import type { ColorScheme } from '@csspicker/shared';
import { ColorSchemeSchema, HoverPinModeSchema, LayerRectSchema } from '@csspicker/shared';
import {
  PREVIEW_VIEWPORTS,
  type Highlight2DNodePayload,
  type LayerStackItem,
  type LayerStackRequestPayload,
  type LayerStackResultPayload,
  type PreviewViewport,
  type SetHoverPinPayload,
  type SetHoverPinResult,
  type SetPreviewEmulationPayload,
} from '../types';
import { isFiniteNumber, isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, ok, type ParseResult } from './parse-result';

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
