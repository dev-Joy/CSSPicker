import {
  DocumentTargetSchema,
  PREVIEW_STYLE_ID,
  ReactTargetSchema,
  StyleContextSchema,
  type ChangeScope,
  type ChangeWarning,
  type DocumentTarget,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { collectDocumentTarget } from '../document-target/collect-document-target';
import { resolveReactTarget } from '../fiber/resolve-react-target';
import { OVERLAY_HOST_ID } from '../overlay/host';
import { detectStyleContext, type StyleSheetLike } from '../style/detect-style-system';
import { isLayerSelection, resolveLayerTarget, type LayerSelection } from './layer-selection';

export { isLayerSelection, type LayerSelection } from './layer-selection';

// ① 소유 PICK_REQUEST / PICK_RESULT payload(§6.4.2 [초안] — envelope.payload 는 unknown, 필드 구조는 ① 정의).

export type PickRequestPayload = {
  readonly requestId: string;
  /** 뷰포트 좌표(clientX/clientY). */
  readonly x: number;
  readonly y: number;
  readonly scope?: ChangeScope;
  readonly layerSelection?: LayerSelection;
};

export type PickResultPayload =
  | {
      readonly requestId: string;
      readonly ok: true;
      readonly reactTarget: ReactTarget;
      readonly styleContext: StyleContext;
      readonly warnings: ChangeWarning[];
      /** spec §6.1.11 — Fiber 미탐지(fiberKey 'unknown') 시에만 존재. */
      readonly documentTarget?: DocumentTarget;
    }
  | {
      readonly requestId: string;
      readonly ok: false;
      readonly error: 'element-not-found' | 'invalid-layer-selection';
    };

const SCOPES: readonly string[] = ['instance', 'component', 'slot'];

const defaultIsExcluded = (element: Element): boolean =>
  element.id === OVERLAY_HOST_ID ||
  element.hasAttribute('data-cp-overlay') ||
  element.id === PREVIEW_STYLE_ID;

export const isPickRequestPayload = (value: unknown): value is PickRequestPayload => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { requestId, x, y, scope, layerSelection } = value as Record<string, unknown>;
  return (
    typeof requestId === 'string' &&
    requestId.length > 0 &&
    typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof y === 'number' &&
    Number.isFinite(y) &&
    (scope === undefined || (typeof scope === 'string' && SCOPES.includes(scope))) &&
    (layerSelection === undefined || isLayerSelection(layerSelection))
  );
};

/** ISOLATED 수신 측 검증(MAIN world 는 페이지와 같은 신뢰 수준이므로 스키마로 재검증한다). */
export const isPickResultPayload = (value: unknown): value is PickResultPayload => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  if (typeof record.requestId !== 'string') {
    return false;
  }
  if (record.ok === false) {
    return record.error === 'element-not-found' || record.error === 'invalid-layer-selection';
  }
  return (
    record.ok === true &&
    ReactTargetSchema.safeParse(record.reactTarget).success &&
    StyleContextSchema.safeParse(record.styleContext).success &&
    Array.isArray(record.warnings) &&
    (record.documentTarget === undefined ||
      DocumentTargetSchema.safeParse(record.documentTarget).success)
  );
};

export type RunPickDeps = {
  readonly doc: Document;
  /** 기본: doc.elementFromPoint. */
  readonly elementAt?: (x: number, y: number) => Element | null;
  readonly elementsAt?: (x: number, y: number) => readonly Element[];
  readonly isExcluded?: (element: Element) => boolean;
  readonly onResolved?: (pickId: string, element: Element) => void;
  readonly sheets?: Iterable<StyleSheetLike>;
  readonly devtoolsHook?: unknown;
  /** documentTarget 수집 여부(기본 true). iframe 등 top frame 이 아니면 false. */
  readonly collectDocumentTarget?: boolean;
};

export const runPick = (payload: PickRequestPayload, deps: RunPickDeps): PickResultPayload => {
  let element: Element | null;
  if (payload.layerSelection !== undefined) {
    const resolved = resolveLayerTarget(
      {
        selection: payload.layerSelection,
        point: { x: payload.x, y: payload.y },
      },
      {
        doc: deps.doc,
        ...(deps.elementsAt === undefined ? {} : { elementsAt: deps.elementsAt }),
        ...(deps.elementAt === undefined ? {} : { elementAt: deps.elementAt }),
        isExcluded: deps.isExcluded ?? defaultIsExcluded,
      },
    );
    if (!resolved.ok) {
      return { requestId: payload.requestId, ok: false, error: 'invalid-layer-selection' };
    }
    element = resolved.element;
  } else {
    const elementAt = deps.elementAt ?? ((x: number, y: number) => deps.doc.elementFromPoint(x, y));
    element = elementAt(payload.x, payload.y);
    if (element === null) {
      return { requestId: payload.requestId, ok: false, error: 'element-not-found' };
    }
  }
  deps.onResolved?.(payload.requestId, element);
  const resolveOptions: Parameters<typeof resolveReactTarget>[1] = {
    ...(payload.scope === undefined ? {} : { scope: payload.scope }),
    ...('devtoolsHook' in deps ? { devtoolsHook: deps.devtoolsHook } : {}),
  };
  const { reactTarget, warnings } = resolveReactTarget(element, resolveOptions);
  const styleContext = detectStyleContext(
    element,
    deps.doc,
    deps.sheets === undefined ? {} : { sheets: deps.sheets },
  );
  const documentTarget =
    reactTarget.fiberKey === 'unknown' && deps.collectDocumentTarget !== false
      ? collectDocumentTarget(element, deps.doc)
      : undefined;
  return {
    requestId: payload.requestId,
    ok: true,
    reactTarget,
    styleContext,
    warnings,
    ...(documentTarget === undefined ? {} : { documentTarget }),
  };
};
