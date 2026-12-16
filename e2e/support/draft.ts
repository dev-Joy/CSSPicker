import { randomUUID } from 'node:crypto';
import {
  StylePendingChangeDraftInputSchema,
  type CssDeclarationDiff,
  type ReactTarget,
  type StyleContext,
  type StylePendingChangeDraftInput,
} from '@csspicker/shared';
import type { AuthoredDeclaration, EditContextResult } from './extension';

export type DriverPick = {
  readonly reactTarget: ReactTarget;
  readonly styleContext: StyleContext;
  readonly warnings: ReadonlyArray<{ code: string; message: string }>;
};

export type BuildDriverDraftOptions = {
  readonly pick: DriverPick;
  readonly editContext: EditContextResult;
  readonly pageUrl: string;
  readonly tabId: number;
  readonly scope?: ReactTarget['scope'];
  readonly property?: string;
  readonly after?: string;
  /** E-3 재현: authored 값이 있어도 before 를 null 로 고정한다. */
  readonly forceBeforeNull?: boolean;
  /** INT-20261206-005538 FR-4·FR-5: changes 없이 styleRequest 단독 드래프트를 만든다. */
  readonly styleRequest?: string;
  /** 혼합 드래프트 재현: styleRequest 와 함께 changes 1건도 전달한다(기본값 false = 단독). */
  readonly mixedWithChanges?: boolean;
};

const DEFAULT_AFTER: Record<string, string> = {
  'background-color': 'rgb(3, 105, 161)',
  color: 'rgb(15, 23, 42)',
  'border-color': 'rgb(148, 163, 184)',
  'border-radius': '0.75rem',
};

const pickAuthored = (
  authored: readonly AuthoredDeclaration[],
  property: string | undefined,
): { declaration: AuthoredDeclaration | undefined; property: string } => {
  if (property !== undefined) {
    return { declaration: authored.find((entry) => entry.property === property), property };
  }
  for (const preferred of ['background-color', 'color', 'border-color']) {
    const found = authored.find((entry) => entry.property === preferred);
    if (found !== undefined) {
      return { declaration: found, property: preferred };
    }
  }
  const first = authored[0];
  return { declaration: first, property: first?.property ?? 'color' };
};

const mergeStyleContext = (
  styleContext: StyleContext,
  editContext: EditContextResult,
): StyleContext => ({
  ...styleContext,
  viewportWidth: editContext.viewportWidth,
  colorScheme: editContext.colorScheme,
  pseudoState: 'default',
  cssVariables: editContext.cssVariables.slice(0, 64),
});

/** 실제 Pick + 편집 컨텍스트로 SidePanel 이 보낼 드래프트를 조립한다(spec §9.2 B-03). */
export const buildDriverDraft = (
  options: BuildDriverDraftOptions,
): StylePendingChangeDraftInput => {
  const { declaration, property } = pickAuthored(options.editContext.authored, options.property);
  const after = options.after ?? DEFAULT_AFTER[property] ?? 'rgb(15, 23, 42)';
  const change: CssDeclarationDiff = {
    property,
    before: options.forceBeforeNull === true ? null : (declaration?.before ?? null),
    beforeComputed: declaration?.beforeComputed ?? '',
    after,
    ...(declaration?.matchedToken === undefined ? {} : { matchedToken: declaration.matchedToken }),
    ...(declaration?.resolvedTokenValue === undefined
      ? {}
      : { resolvedTokenValue: declaration.resolvedTokenValue }),
  };

  return StylePendingChangeDraftInputSchema.parse({
    clientChangeId: randomUUID(),
    origin: new URL(options.pageUrl).origin,
    pageUrl: options.pageUrl,
    tabId: options.tabId,
    reactTarget: {
      ...options.pick.reactTarget,
      scope: options.scope ?? options.pick.reactTarget.scope,
    },
    styleContext: mergeStyleContext(options.pick.styleContext, options.editContext),
    // styleRequest 단독은 changes: [] 로 보내 refine 이 styleRequest 만 계수하게 한다(005538 FR-2).
    changes:
      options.styleRequest === undefined || options.mixedWithChanges === true ? [change] : [],
    instanceCount: options.editContext.instanceCount,
    ...(options.styleRequest === undefined ? {} : { styleRequest: options.styleRequest }),
    ...(options.pick.warnings.length === 0 ? {} : { warnings: [...options.pick.warnings] }),
    ...(options.editContext.styleProps === undefined
      ? {}
      : { styleProps: options.editContext.styleProps }),
  });
};

export type SyntheticDraftOptions = {
  readonly reactTarget: ReactTarget;
  readonly styleContext: StyleContext;
  readonly pageUrl: string;
  readonly tabId: number;
  readonly changes: CssDeclarationDiff[];
  readonly instanceCount?: number | null;
  readonly note?: string;
  /** E-9 격리 재현: pageUrl 과 다른 origin(비루프백 등)을 강제한다. */
  readonly origin?: string;
  /** rawCss 단독(#6 그룹 제외 'other') 재현용 사용자 직접 작성 CSS. */
  readonly rawCss?: string;
};

/** E-5·E-9·E-10 주입용 합성 드래프트(X-08). 실제 파일을 가리키는 위치·지문을 호출부가 제공한다. */
export const syntheticDraft = (options: SyntheticDraftOptions): StylePendingChangeDraftInput =>
  StylePendingChangeDraftInputSchema.parse({
    clientChangeId: randomUUID(),
    origin: options.origin ?? new URL(options.pageUrl).origin,
    pageUrl: options.pageUrl,
    tabId: options.tabId,
    reactTarget: options.reactTarget,
    styleContext: options.styleContext,
    changes: options.changes,
    ...(options.rawCss === undefined ? {} : { rawCss: options.rawCss }),
    ...(options.instanceCount === undefined ? {} : { instanceCount: options.instanceCount }),
    ...(options.note === undefined ? {} : { note: options.note }),
  });
