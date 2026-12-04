import {
  ReactTargetSchema,
  StyleContextSchema,
  type ChangeScope,
  type ChangeWarning,
  type ReactTarget,
  type StyleContext,
} from '@csspicker/shared';
import { resolveReactTarget } from '../fiber/resolve-react-target';
import { detectStyleContext, type StyleSheetLike } from '../style/detect-style-system';

// ① 소유 PICK_REQUEST / PICK_RESULT payload(§6.4.2 [초안] — envelope.payload 는 unknown, 필드 구조는 ① 정의).

export type PickRequestPayload = {
  readonly requestId: string;
  /** 뷰포트 좌표(clientX/clientY). */
  readonly x: number;
  readonly y: number;
  readonly scope?: ChangeScope;
};

export type PickResultPayload =
  | {
      readonly requestId: string;
      readonly ok: true;
      readonly reactTarget: ReactTarget;
      readonly styleContext: StyleContext;
      readonly warnings: ChangeWarning[];
    }
  | { readonly requestId: string; readonly ok: false; readonly error: 'element-not-found' };

const SCOPES: readonly string[] = ['instance', 'component', 'slot'];

export const isPickRequestPayload = (value: unknown): value is PickRequestPayload => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { requestId, x, y, scope } = value as Record<string, unknown>;
  return (
    typeof requestId === 'string' &&
    requestId.length > 0 &&
    typeof x === 'number' &&
    Number.isFinite(x) &&
    typeof y === 'number' &&
    Number.isFinite(y) &&
    (scope === undefined || (typeof scope === 'string' && SCOPES.includes(scope)))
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
    return record.error === 'element-not-found';
  }
  return (
    record.ok === true &&
    ReactTargetSchema.safeParse(record.reactTarget).success &&
    StyleContextSchema.safeParse(record.styleContext).success &&
    Array.isArray(record.warnings)
  );
};

export type RunPickDeps = {
  readonly doc: Document;
  /** 기본: doc.elementFromPoint. */
  readonly elementAt?: (x: number, y: number) => Element | null;
  readonly sheets?: Iterable<StyleSheetLike>;
  readonly devtoolsHook?: unknown;
};

export const runPick = (payload: PickRequestPayload, deps: RunPickDeps): PickResultPayload => {
  const elementAt = deps.elementAt ?? ((x: number, y: number) => deps.doc.elementFromPoint(x, y));
  const element = elementAt(payload.x, payload.y);
  if (element === null) {
    return { requestId: payload.requestId, ok: false, error: 'element-not-found' };
  }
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
  return { requestId: payload.requestId, ok: true, reactTarget, styleContext, warnings };
};
