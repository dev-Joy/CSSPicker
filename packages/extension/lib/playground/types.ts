import type { ReactTarget, StyleContext } from '@csspicker/shared';

// INT-20261209-152451 — Playground 모드 타입 SSOT(as const 유니언).
// 공유 계약 타입은 @csspicker/shared 에서만 import 하고 여기서 재정의하지 않는다.

export const PLAYGROUND_GROUPS = ['card', 'field', 'action', 'previewState'] as const;
export type PlaygroundGroup = (typeof PLAYGROUND_GROUPS)[number];

/** 그룹별 "현재 선택으로 지정" 대상이 되는 그룹(미리보기 상태 제외). */
export const PLAYGROUND_TARGET_GROUPS = ['card', 'field', 'action'] as const;
export type PlaygroundTargetGroup = (typeof PLAYGROUND_TARGET_GROUPS)[number];

export const SHADOW_LEVELS = ['none', 'soft', 'medium', 'strong'] as const;
export type ShadowLevel = (typeof SHADOW_LEVELS)[number];

export const LABEL_MODES = ['top', 'inline', 'placeholder'] as const;
export type LabelMode = (typeof LABEL_MODES)[number];

export const LINK_LAYOUTS = ['vertical', 'horizontal'] as const;
export type LinkLayout = (typeof LINK_LAYOUTS)[number];

export type PlaygroundValues = {
  readonly card: {
    readonly widthPx: number;
    readonly paddingPx: number;
    readonly radiusPx: number;
    readonly shadow: ShadowLevel;
    readonly border: boolean;
    readonly brandHeader: {
      readonly enabled: boolean;
      readonly title: string;
      readonly subtitle: string;
    };
  };
  readonly field: {
    readonly labelMode: LabelMode;
    readonly gapPx: number;
    readonly inputHeightPx: number;
    readonly inputRadiusPx: number;
  };
  readonly action: {
    readonly buttonFullWidth: boolean;
    readonly buttonRadiusPx: number;
    readonly accentHue: number;
    readonly linkLayout: LinkLayout;
    readonly linkTopMarginPx: number;
  };
  /** FR-2 — 프롬프트에는 포함하지 않는 미리보기 상태(UI 전용). */
  readonly previewState: {
    readonly pwChanged: boolean;
    readonly loginError: boolean;
    readonly submitting: boolean;
  };
};

export const PRESET_IDS = [
  'current',
  'modernMinimal',
  'compactAdmin',
  'softElevated',
  'placeholderOnly',
] as const;
export type PresetId = (typeof PRESET_IDS)[number];
/** FR-3 — 개별 컨트롤을 수정하면 프리셋 선택은 "사용자 지정"으로 전환된다. */
export type PresetSelection = PresetId | 'custom';

/** 폴백 표시("기본값") 대상이 되는 컨트롤 키(수치·열거·토글). */
export const PLAYGROUND_CONTROL_KEYS = [
  'card.widthPx',
  'card.paddingPx',
  'card.radiusPx',
  'card.shadow',
  'card.border',
  'card.brandHeader.enabled',
  'field.labelMode',
  'field.gapPx',
  'field.inputHeightPx',
  'field.inputRadiusPx',
  'action.buttonFullWidth',
  'action.buttonRadiusPx',
  'action.accentHue',
  'action.linkLayout',
  'action.linkTopMarginPx',
] as const;
export type PlaygroundControlKey = (typeof PLAYGROUND_CONTROL_KEYS)[number];

/** FR-4·Q5=B — 그룹별 대상 컴포넌트 명칭·파일. */
export type PlaygroundGroupTarget = {
  readonly componentName: string;
  readonly file: string | null;
  /** 그룹 지정 시점의 계산값 스냅샷(미지정 시 현재 선택 스냅샷 폴백). */
  readonly computed?: Readonly<Record<string, string>>;
};

export type PlaygroundGroupTargets = Readonly<
  Partial<Record<PlaygroundTargetGroup, PlaygroundGroupTarget>>
>;

/** FR-5 — 프롬프트 생성 입력(대상 화면·파일·CSS 변수·그룹 지정·폴백 키). */
export type PlaygroundTarget = {
  readonly screenLabel: string | null;
  readonly file: string | null;
  readonly cssVariables: ReadonlyArray<{ readonly name: string; readonly value: string }>;
  readonly groups: PlaygroundGroupTargets;
  readonly fallbackKeys: readonly PlaygroundControlKey[];
};

/** SidePanel 의 로컬 Selection(App.tsx) 구조적 부분집합 — Selection 타입은 export 하지 않는다. */
export type PlaygroundSelection = {
  readonly reactTarget: Pick<ReactTarget, 'fiberKey' | 'location' | 'componentChain'>;
  readonly styleContext: Pick<StyleContext, 'cssVariables'>;
};
