import type {
  ChangeScope,
  ColorScheme,
  CssVariableEntry,
  DocumentTarget,
  DomMoveMutation,
  HoverPinMode,
  LayerRect,
  PreviewPatch,
  ReactTarget,
  SourceLocation,
  StylePreviewContext,
  StylePreviewPatch,
  StyleProps,
} from '@csspicker/shared';
import type { HoverPinFallbackReason } from '../hover-pin/chrome-debugger';
import type { ComputedDeclaration } from '../diff/baseline';
import type { TokenColor } from '../preview/token-color';
import type { RequestViewport } from '../style-request/condition-phrases';
import type { RequestState } from '../style-request/state-phrases';
import type { LayoutAnswers, LayoutChoice, LayoutIntent } from '../layout/layout-intent';
import type { LayoutDeclaration, LayoutFailure, LayoutAxis } from '../layout/resolve-layout';
import type { StyleReferenceSource, StyleReferenceValues } from '../style-copy/collect-style-diff';

// spec §6.4 — ② 소유 메시지 타입(네임스페이스). ① 타입과 충돌하지 않도록 별도 상수로 관리한다.
// SidePanel → SW → ISOLATED 구간은 payload 에 tabId 를 포함하고, content → SW → SidePanel 중계 시
// SW 가 sender.tab/frameId 를 envelope 에 덧붙인다.

export const FEATURE_MESSAGE_TYPES = {
  OVERLAY_PICK_MODE: 'OVERLAY_PICK_MODE',
  PICK_STATE: 'PICK_STATE',
  EDIT_CONTEXT_REQUEST: 'EDIT_CONTEXT_REQUEST',
  EDIT_CONTEXT_RESULT: 'EDIT_CONTEXT_RESULT',
  PREVIEW_SET: 'PREVIEW_SET',
  PREVIEW_SET_RESULT: 'PREVIEW_SET_RESULT',
  PREVIEW_TOGGLE_ITEM: 'PREVIEW_TOGGLE_ITEM',
  PREVIEW_REMOVE_ITEM: 'PREVIEW_REMOVE_ITEM',
  PREVIEW_RESET_TAB: 'PREVIEW_RESET_TAB',
  PREVIEW_REKEY: 'PREVIEW_REKEY',
  PREVIEW_CLEAR: 'PREVIEW_CLEAR',
  /** INT-20261218-123839 — EditPanel 자연어 스타일 요청 인라인 DOM 미리보기(embed 내부 전용). */
  INLINE_STYLE_PREVIEW_SET: 'INLINE_STYLE_PREVIEW_SET',
  INLINE_STYLE_PREVIEW_CLEAR: 'INLINE_STYLE_PREVIEW_CLEAR',
  INLINE_STYLE_PREVIEW_RESULT: 'INLINE_STYLE_PREVIEW_RESULT',
  /** INT-20261224-123630 FR-13 — LLM 미리보기용 구조·스타일 컨텍스트 수집(embed 내부 전용). */
  STYLE_PREVIEW_CONTEXT_REQUEST: 'STYLE_PREVIEW_CONTEXT_REQUEST',
  STYLE_PREVIEW_CONTEXT_RESULT: 'STYLE_PREVIEW_CONTEXT_RESULT',
  /** INT-20261225-011033 — 배치 컨트롤을 쓸 수 있는지 읽는다(embed 내부 전용). */
  LAYOUT_STATE_REQUEST: 'LAYOUT_STATE_REQUEST',
  LAYOUT_STATE_RESULT: 'LAYOUT_STATE_RESULT',
  /** INT-20261225-011037 — 스타일을 가져올 기준 요소를 읽은 결과. */
  STYLE_REFERENCE_RESULT: 'STYLE_REFERENCE_RESULT',
  /** INT-20261215-143721 — 에이전트 라이브 프리뷰 적용·정리·결과 회신. */
  AGENT_PREVIEW_SET: 'AGENT_PREVIEW_SET',
  AGENT_PREVIEW_CLEAR: 'AGENT_PREVIEW_CLEAR',
  AGENT_PREVIEW_RESULT: 'AGENT_PREVIEW_RESULT',
  SET_HOVER_PIN: 'SET_HOVER_PIN',
  SET_HOVER_PIN_RESULT: 'SET_HOVER_PIN_RESULT',
  /** INT-20261210-222227 — 미리보기 배경·뷰포트 에뮬레이션(SW 직접 처리, 결과는 SidePanel 브로드캐스트). */
  SET_PREVIEW_EMULATION: 'SET_PREVIEW_EMULATION',
  PREVIEW_EMULATION_RESULT: 'PREVIEW_EMULATION_RESULT',
  HIGHLIGHT_2D_NODE: 'HIGHLIGHT_2D_NODE',
  LAYER_STACK_REQUEST: 'LAYER_STACK_REQUEST',
  LAYER_STACK_RESULT: 'LAYER_STACK_RESULT',
  /** INT-20261215-140844 — 드래그 기반 DOM 이동(reorder) 모드·히스토리·좌표 수집. */
  DOM_MOVE_MODE_SET: 'DOM_MOVE_MODE_SET',
  DOM_MOVE_MODE_STATE: 'DOM_MOVE_MODE_STATE',
  DOM_MOVE_UNDO: 'DOM_MOVE_UNDO',
  DOM_MOVE_REDO: 'DOM_MOVE_REDO',
  DOM_MOVE_REVERT_ITEM: 'DOM_MOVE_REVERT_ITEM',
  DOM_MOVE_CLEAR_HISTORY: 'DOM_MOVE_CLEAR_HISTORY',
  DOM_MOVE_COMMITTED: 'DOM_MOVE_COMMITTED',
  DOM_MOVE_HISTORY_UPDATED: 'DOM_MOVE_HISTORY_UPDATED',
  DOM_MOVE_RESOLVE_REQUEST: 'DOM_MOVE_RESOLVE_REQUEST',
  DOM_MOVE_RESOLVE_RESULT: 'DOM_MOVE_RESOLVE_RESULT',
  TAB_NAVIGATED: 'TAB_NAVIGATED',
} as const;

/** ISOLATED → MAIN 편집 컨텍스트 수집 지시(envelope.payload). */
export type EditContextRequestPayload = {
  readonly pickId: string;
  /** FR-03 — Breadcrumb 층 재선택 시 ① componentChain 인덱스(0 = leaf). */
  readonly layerIndex?: number;
};

/** ISOLATED → MAIN 브리지 요청: Pick 좌표 + ① 결과(선택) + 층 재선택 인덱스(선택). */
export type EditContextBridgeRequest = {
  readonly pickId: string;
  readonly point?: { readonly x: number; readonly y: number };
  readonly reactTarget?: ReactTarget;
  readonly layerIndex?: number;
  /** FR-2·FR-3 — 층 식별자 기반 Pick 요청 여부(바인딩 미보유 시 좌표 폴백 금지). */
  readonly fromLayerSelection?: boolean;
};

/** authored `before` 한 건(B-02 — ② MAIN 수집기 산출). beforeComputed 는 같은 속성의 computed 값. */
export type AuthoredDeclaration = {
  readonly property: string;
  readonly before: string | null;
  readonly beforeComputed: string;
  readonly matchedToken?: string;
  readonly resolvedTokenValue?: string;
};

/** MAIN → ISOLATED → SW → SidePanel 편집 컨텍스트 결과. */
export type EditContextResult = {
  readonly pickId: string;
  readonly viewportWidth: number;
  readonly viewportHeight?: number;
  readonly colorScheme: ColorScheme;
  /** E-12 — px↔rem 환산 기준 root font-size(px). */
  readonly rootFontSizePx: number;
  readonly cssVariables: CssVariableEntry[];
  readonly instanceCount: number | null;
  readonly instanceCountTruncated: boolean;
  readonly authored: AuthoredDeclaration[];
  /** INT-20261225-011031 — 미리보기를 걷고 읽은 선택 요소의 처음 배치. 비교에만 쓴다. */
  readonly computed?: readonly ComputedDeclaration[];
  readonly portalBoundaryIndexes: number[];
  readonly targetKeySet: string[];
  /** FR-03 — Breadcrumb 층 재선택(layerIndex) 결과에만 포함된다. */
  readonly reactTarget?: ReactTarget;
  /** FR-11 — 선택된 층 요소의 뷰포트 기준 bounding rect(T-04 2D 하이라이트 이동용). */
  readonly rect?: LayerRect;
  /** INT-20261211-140650 — 선택 요소를 렌더링한 컴포넌트의 스타일 결정 props(allowlist, Fiber 탐지 시). */
  readonly styleProps?: StyleProps;
  /** INT-20261225-011031 — 직계 부모의 위치와 처음 값. 위치를 알 수 없으면 없다. */
  readonly parent?: EditContextParent;
};

export type EditContextParent = {
  readonly reactTarget: ReactTarget;
  readonly documentTarget?: DocumentTarget;
  readonly authored: readonly AuthoredDeclaration[];
  readonly computed: readonly ComputedDeclaration[];
};

export const EDIT_CONTEXT_ERROR_CODES = ['PICK_EXPIRED'] as const;

export type EditContextErrorCode = (typeof EDIT_CONTEXT_ERROR_CODES)[number];

/** FR-3 — Pick 바인딩 만료(LRU 축출) 시 MAIN 이 회신하는 오류 payload(좌표 폴백 금지). */
export type EditContextErrorResult = {
  readonly pickId: string;
  readonly ok: false;
  readonly error: EditContextErrorCode;
};

/** INT-20261225-011037 — 기준 요소와 비교할 선택 요소. */
export type StyleReferenceRequest = {
  readonly changeId: string;
  readonly targets: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
  /** 이전 편집이 바꾼 속성. 미리보기를 꺼 두면 화면 값에 없어 따로 알린다. */
  readonly edited?: readonly string[];
};

export type OverlayPickModePayload = {
  readonly tabId: number;
  readonly enabled: boolean;
} & ({ readonly purpose?: 'select' } | ({ readonly purpose: 'reference' } & StyleReferenceRequest));

export const STYLE_REFERENCE_FAILURES = ['same-element', 'not-found', 'hover-wait'] as const;

export type StyleReferenceFailure = (typeof STYLE_REFERENCE_FAILURES)[number];

export type StyleReferenceResultPayload = { readonly changeId: string } & (
  | {
      readonly ok: true;
      readonly groups: StyleReferenceValues;
      readonly reference: StyleReferenceSource;
      readonly differentKind: boolean;
    }
  /** hover-wait 는 실패가 아니라 계속 기다린다는 알림이다. */
  | { readonly ok: false; readonly reason: StyleReferenceFailure }
);

/** SW 전용 — content 부재로 Pick 활성화 명령이 전달되지 못한 사유(§6.4). */
export const PICK_STATE_REASONS = ['content-unavailable'] as const;

export type PickStateReason = (typeof PICK_STATE_REASONS)[number];

/** FR-02 — content 가 Pick 종료/취소를 SidePanel 에 알린다(tabId 는 SW 가 보강). */
export type PickStatePayload = {
  readonly tabId?: number;
  readonly enabled: boolean;
  /** content 발신 시 미포함, SW 실패 보고 전용. */
  readonly reason?: PickStateReason;
};

export type PreviewTargets = {
  readonly scope: ChangeScope;
  readonly slotSelector?: string;
  /** MAIN 이 스탬프한 타깃 토큰(i-/c-). 미지정 시 content 가 마지막 EDIT_CONTEXT_RESULT 토큰을 쓴다. */
  readonly mountTokens?: readonly string[];
};

export type PreviewSetPayload = {
  readonly tabId: number;
  readonly changeId: string;
  readonly cssRule: string;
  /** 선택 요소의 부모에 적용할 규칙. */
  readonly parentCssRule?: string;
  readonly targets: PreviewTargets;
};

/** E-14 — content 가 PREVIEW_SET 직후 top frame 에서 올리는 타깃 마킹 결과. */
export type PreviewSetResultPayload = {
  readonly tabId?: number;
  readonly changeId: string;
  readonly marked: number;
  readonly detached: boolean;
};

export type PreviewToggleItemPayload = {
  readonly tabId: number;
  readonly changeId: string;
  readonly enabled: boolean;
};

export type PreviewRemoveItemPayload = {
  readonly tabId: number;
  readonly changeId: string;
};

export type PreviewResetTabPayload = {
  readonly tabId: number;
  /** 현재 탭의 draft changeId 집합만 전달한다(claimed 보호). */
  readonly changeIds: readonly string[];
};

export type PreviewRekeyPayload = {
  readonly tabId: number;
  readonly fromId: string;
  readonly toId: string;
};

/** NFR-05 — SW→content. 탭 이동 시 이전 라우트 프리뷰·마킹·hover 강제 상태 전체 해제. */
export type PreviewClearPayload = {
  readonly tabId: number;
};

/** INT-20261218-123839 — 인라인 미리보기 적용 실패 사유(embed 내부 전용). */
export const INLINE_STYLE_PREVIEW_REASONS = [
  'detached',
  'ambiguous',
  'safety-rejected',
  'unsupported-target',
  'nothing-applied',
] as const;

export type InlineStylePreviewReason = (typeof INLINE_STYLE_PREVIEW_REASONS)[number];

export type InlineStylePreviewDeclaration = {
  readonly property: string;
  readonly value: string;
};

export type InlineStylePreviewSetPayload = {
  readonly tabId: number;
  readonly changeId: string;
  readonly declarations: readonly InlineStylePreviewDeclaration[];
  readonly targets: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
  readonly llmPatches?: readonly StylePreviewPatch[];
  readonly requestSeq?: number;
  readonly intents?: readonly LayoutIntent[];
  readonly answers?: LayoutAnswers;
  readonly asksFit?: boolean;
  readonly saved?: SavedLayout;
  /** INT-20261225-011034 — 상태별 값과, 계산만 하는 다른 화면 크기의 배치. */
  readonly stateDeclarations?: readonly {
    readonly state: RequestState;
    readonly declarations: readonly InlineStylePreviewDeclaration[];
  }[];
  readonly savedTransition?: string;
  readonly conditional?: readonly ConditionalLayout[];
  /** INT-20261225-011039 — 색인지 확인할 변수. 화면 크기별 요청에만 쓴 것도 담는다. */
  readonly tokenNames?: readonly string[];
};

export type LayoutLayer = {
  /** 선택 요소 안쪽의 배치. */
  readonly self: readonly InlineStylePreviewDeclaration[];
  readonly parent: readonly InlineStylePreviewDeclaration[];
};

/** 이미 저장한 배치 하나. viewport 가 있으면 그 화면 크기에서만 쓴다. */
export type SavedLayoutStep = LayoutLayer & { readonly viewport?: RequestViewport };

/** 다른 화면 크기에 쓸 배치 요청 하나. */
export type ConditionalLayout = {
  readonly intents: readonly LayoutIntent[];
  /** 이 조건에서도 함께 적용되는 앞 요청의 순번. */
  readonly under: readonly number[];
  /** 저장한 조건 없는 배치. */
  readonly saved: readonly LayoutLayer[];
  /** 저장한 조건부 배치 중 이 조건에서도 쓰이는 것. */
  readonly savedUnder: readonly LayoutLayer[];
};

/** INT-20261225-011033 — 이 항목에 이미 저장한 배치. 미리보기를 끄면 화면에서는 읽을 수 없다. */
export type SavedLayout = {
  readonly self: readonly InlineStylePreviewDeclaration[];
  readonly parent: readonly InlineStylePreviewDeclaration[];
  /** `self` 중 밀기로 넣은 속성과 그 방향. */
  readonly placed: Readonly<Record<string, LayoutAxis>>;
};

/** INT-20261225-011031 — 배치 의도를 계산해 적용한 결과. 화면 상태에 달린 이유는 failures 로만 알린다. */
export type InlineStyleLayoutResult = {
  readonly target: 'parent' | 'self' | null;
  readonly declarations: readonly LayoutDeclaration[];
  readonly parentDeclarations: readonly LayoutDeclaration[];
  /** 바뀌는 상자의 직계 자식 수. */
  readonly affectedCount: number;
  readonly notes: readonly string[];
  readonly failures: readonly LayoutFailure[];
  readonly choices: readonly LayoutChoice[];
};

/** INT-20261225-011033 — 누르기 전에 알아야 하는 배치 컨트롤 상태. AI 에는 보내지 않는다. */
export type LayoutState = {
  /** 바꿀 상자가 이미 다음 줄로 넘긴다. */
  readonly isWrapped: boolean;
  /** 컨트롤 → 쓸 수 없는 이유. 쓸 수 있으면 없다. */
  readonly blocked: Readonly<Record<string, string | undefined>>;
};

export type LayoutStateResultPayload = {
  readonly changeId: string;
  /** 요소를 찾지 못하면 null. */
  readonly layout: LayoutState | null;
};

/** LLM 패치 적용 결과. self·parent 는 선언 수, children 은 요소 수다. */
export type InlineStyleLlmResult = {
  readonly self: number;
  readonly parent: number;
  readonly children: number;
  readonly droppedCount: number;
  readonly truncatedChildren: number;
  readonly parentRejected: boolean;
};

export type StylePreviewContextRequestPayload = {
  readonly tabId: number;
  readonly changeId: string;
  readonly requestSeq: number;
  readonly targets: PreviewTargets;
  readonly documentTarget?: DocumentTarget;
};

export type StylePreviewContextResultPayload = {
  readonly changeId: string;
  readonly requestSeq: number;
} & (
  | { readonly ok: true; readonly context: StylePreviewContext }
  | {
      readonly ok: false;
      readonly reason: 'detached' | 'ambiguous' | 'unsupported-target';
    }
);

export type InlineStylePreviewClearPayload = {
  readonly tabId: number;
  readonly changeId?: string;
};

export type InlineStylePreviewResultPayload = {
  readonly tabId?: number;
  readonly changeId: string;
  readonly applied: boolean;
  readonly appliedCount: number;
  readonly reason?: InlineStylePreviewReason;
  readonly requestSeq?: number;
  readonly llm?: InlineStyleLlmResult;
  readonly skippedProperties?: readonly string[];
  readonly layout?: InlineStyleLayoutResult;
  /** 부모를 바꿨을 때 부모의 직계 자식 수. */
  readonly parentChildCount?: number;
  readonly overflows?: boolean;
  /** `conditional` 과 같은 순서의 계산 결과. */
  readonly conditional?: readonly InlineStyleLayoutResult[];
  /** 지금 쓰는 전환과 합쳐 실제로 보인 값. 확정하면 이 값을 저장한다. */
  readonly transition?: string;
  readonly tokens?: readonly TokenColor[];
};

/** INT-20261215-143721 — SidePanel→content 에이전트 프리뷰 패치(change 타깃용 resolvedTargets 선택 첨부). */
export type AgentPreviewPatch = PreviewPatch & {
  readonly resolvedTargets?: PreviewTargets;
};

/** INT-20261215-143721 §6.7 — SidePanel→SW→content 에이전트 프리뷰 적용 명령. */
export type AgentPreviewSetPayload = {
  readonly tabId?: number;
  readonly previewId: string;
  readonly variantId: string;
  readonly patches: readonly AgentPreviewPatch[];
};

/** INT-20261215-143721 §6.7 — SidePanel/SW→content 에이전트 프리뷰 정리 명령. */
export type AgentPreviewClearPayload = {
  readonly tabId?: number;
  readonly previewId?: string;
};

/** INT-20261215-143721 §6.7 — content→SW→SidePanel 에이전트 프리뷰 매칭 결과 회신. */
export type AgentPreviewResultPayload = {
  readonly tabId?: number;
  readonly previewId: string;
  readonly variantId: string;
  readonly matchedCount: number;
  readonly unmatchedTargets: readonly string[];
  readonly truncatedCount?: number;
};

/** NFR-05 — SW→SidePanel. 탭 이동으로 서버 미전송 draft 목록을 무효화한다(tabId 는 SW 생성). */
export type TabNavigatedPayload = {
  readonly tabId: number;
};

export type SetHoverPinPayload = {
  readonly tabId: number;
  readonly enabled: boolean;
  readonly mode: HoverPinMode;
  /** MAIN 이 스탬프한 타깃 토큰. 미지정 시 content 가 마지막 EDIT_CONTEXT_RESULT 토큰을 쓴다. */
  readonly mountTokens?: readonly string[];
};

export type SetHoverPinResult = {
  readonly tabId?: number;
  readonly appliedMode: HoverPinMode;
  readonly fallbackReason?: HoverPinFallbackReason;
  /** E-02 — CORS(SecurityError)로 `:hover` 복제에 실패한 시트 수. */
  readonly blockedCount?: number;
};

/** INT-20261210-222227 — 미리보기 뷰포트(extension-local 계약, shared 미변경). `'desktop'` = override 해제. */
export const PREVIEW_VIEWPORTS = ['desktop', 'mobile-390'] as const;
export type PreviewViewport = (typeof PREVIEW_VIEWPORTS)[number];

export type PreviewEmulationError =
  | 'cdp-conflict'
  | 'attach-failed'
  | 'command-failed'
  | 'detached';

export type SetPreviewEmulationPayload = {
  readonly tabId: number;
  /** null = 페이지 기본(에뮬레이션 없음), `'light'`/`'dark'` = 강제. */
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
};

export type PreviewEmulationResult = {
  readonly tabId: number;
  readonly colorScheme: ColorScheme | null;
  readonly viewport: PreviewViewport;
  readonly error?: PreviewEmulationError;
};

export type Highlight2DNodePayload = {
  readonly tabId: number;
  readonly nodeId: string | null;
  readonly rect?: LayerRect;
};

/** ISOLATED → MAIN — 우클릭 층 목록 팝업용 좌표 스택 컴포넌트 이름 조회 요청(1회 왕복). */
export type LayerStackRequestPayload = {
  readonly requestId: string;
  readonly x: number;
  readonly y: number;
};

/** MAIN → ISOLATED — 좌표 스택 각 인덱스의 컴포넌트 이름 항목. */
export type LayerStackItem = {
  readonly index: number;
  readonly componentName?: string;
};

/** MAIN → ISOLATED — 우클릭 층 목록 팝업용 컴포넌트 이름 조회 결과. */
export type LayerStackResultPayload = {
  readonly requestId: string;
  readonly items: readonly LayerStackItem[];
};

/** INT-20261215-140844 — SidePanel → SW → content 이동 모드 활성/비활성 전환. */
export type DomMoveModeSetPayload = {
  readonly tabId: number;
  readonly enabled: boolean;
};

/** INT-20261215-140844 — content → SW → SidePanel 이동 모드 상태 통지(reason 은 SW 전용). */
export type DomMoveModeStatePayload = {
  readonly tabId?: number;
  readonly enabled: boolean;
  readonly reason?: PickStateReason;
};

/** INT-20261215-140844 — SidePanel → SW → content 이동 Undo 명령. */
export type DomMoveUndoPayload = {
  readonly tabId: number;
  readonly entryId?: string;
};

/** INT-20261215-140844 — SidePanel → SW → content 이동 Redo 명령. */
export type DomMoveRedoPayload = {
  readonly tabId: number;
  readonly entryId?: string;
};

/** INT-20261215-140844 — SidePanel → SW → content 특정 dom_move 항목 DOM 원복 명령. */
export type DomMoveRevertItemPayload = {
  readonly tabId: number;
  readonly moveId: string;
};

/**
 * INT-20261215-140844 — SidePanel → SW → content 히스토리 스택 초기화 명령.
 * `revert: true` 면 LIFO Undo 로 DOM 을 원복한 뒤 비운다(FR-09.1 Reset).
 * `expectedMoveIds` 는 원복돼야 할 이동 id — 기록에 없으면 새로고침 안내 경고를 보낸다.
 */
export type DomMoveClearHistoryPayload = {
  readonly tabId: number;
  readonly revert?: boolean;
  readonly expectedMoveIds?: readonly string[];
  readonly keepMoveIds?: readonly string[];
};

/** INT-20261215-140844 — content → SW → SidePanel 드롭 커밋 보고. */
export type DomMoveCommittedPayload = {
  readonly tabId?: number;
  readonly moveId: string;
  readonly mutation: DomMoveMutation;
  readonly pageUrl: string;
  readonly title: string;
  readonly historyCounts: {
    readonly undoCount: number;
    readonly redoCount: number;
  };
  // FR-09.4 — 소스 해석 대기 중 Undo 된 이동(큐에 숨김 항목으로만 기록).
  readonly undone?: boolean;
};

/** INT-20261215-140844 — content → SW → SidePanel Undo/Redo/원복 결과 동기화. */
export type DomMoveHistoryUpdatedPayload = {
  readonly tabId?: number;
  readonly undoCount: number;
  readonly redoCount: number;
  readonly revertedMoveId?: string;
  readonly reappliedMoveId?: string;
  readonly warning?: string;
};

/** INT-20261215-140844 — ISOLATED → MAIN 이동·기준 요소 React Fiber 좌표 조회 요청. */
export type DomMoveResolveRequestPayload = {
  readonly moveId: string;
};

/** INT-20261215-140844 — MAIN → ISOLATED 이동·기준 요소 React Fiber 좌표 조회 결과. */
export type DomMoveResolveResultPayload = {
  readonly moveId: string;
  readonly movedElementSource: SourceLocation | null;
  readonly referenceElementSource: SourceLocation | null;
  readonly movedReactTarget?: ReactTarget;
  readonly referenceReactTarget?: ReactTarget;
  readonly listKeyHint?: string;
};
