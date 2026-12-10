import type {
  ChangeScope,
  ColorScheme,
  CssVariableEntry,
  HoverPinMode,
  Layer3DMode,
  Layer3DSnapshot,
  Layer3DViewState,
  LayerRect,
  ReactTarget,
} from '@csspicker/shared';
import type { HoverPinFallbackReason } from '../hover-pin/chrome-debugger';
import type { Layer3DCloneBundle } from '../layer-3d/dom-clone-types';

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
  SET_HOVER_PIN: 'SET_HOVER_PIN',
  SET_HOVER_PIN_RESULT: 'SET_HOVER_PIN_RESULT',
  /** INT-20261210-222227 — 미리보기 배경·뷰포트 에뮬레이션(SW 직접 처리, 결과는 SidePanel 브로드캐스트). */
  SET_PREVIEW_EMULATION: 'SET_PREVIEW_EMULATION',
  PREVIEW_EMULATION_RESULT: 'PREVIEW_EMULATION_RESULT',
  CAPTURE_3D_SNAPSHOT: 'CAPTURE_3D_SNAPSHOT',
  SNAPSHOT_3D_RESULT: 'SNAPSHOT_3D_RESULT',
  PREPARE_CAPTURE_HIDE: 'PREPARE_CAPTURE_HIDE',
  RESTORE_AFTER_CAPTURE: 'RESTORE_AFTER_CAPTURE',
  HIGHLIGHT_2D_NODE: 'HIGHLIGHT_2D_NODE',
  SNAPSHOT_DIRTY: 'SNAPSHOT_DIRTY',
  LAYER_STACK_REQUEST: 'LAYER_STACK_REQUEST',
  LAYER_STACK_RESULT: 'LAYER_STACK_RESULT',
  /** INT-20261210-003123 — 선택 노드 1건 온디맨드 props/computed style 조회(스냅샷 계약 불변). */
  NODE_PROPS_REQUEST: 'NODE_PROPS_REQUEST',
  NODE_PROPS_RESULT: 'NODE_PROPS_RESULT',
  TAB_NAVIGATED: 'TAB_NAVIGATED',
  /** INT-20261206-005147 — 별도 3D 창 제어(SidePanel·별도 창 → SW, 응답은 SW 전용 리스너 소유). */
  OPEN_DETACHED_3D_WINDOW: 'OPEN_DETACHED_3D_WINDOW',
  FOCUS_DETACHED_3D_WINDOW: 'FOCUS_DETACHED_3D_WINDOW',
  CLOSE_DETACHED_3D_WINDOW: 'CLOSE_DETACHED_3D_WINDOW',
  QUERY_DETACHED_3D_WINDOW: 'QUERY_DETACHED_3D_WINDOW',
  /** SW → SidePanel·별도 창 브로드캐스트. */
  DETACHED_3D_WINDOW_STATUS: 'DETACHED_3D_WINDOW_STATUS',
  /** 별도 창 → SidePanel — 노드 선택·편집 위임(큐 단일화 D-12). */
  LAYER3D_WINDOW_SELECTED: 'LAYER3D_WINDOW_SELECTED',
} as const;

/** INT-20261206-005146 — 3D 스냅샷 바인딩 기반 비좌표 대상 참조. */
export type SnapshotNodeRef = {
  readonly snapshotId: string;
  readonly nodeId: string;
};

/** ISOLATED → MAIN 편집 컨텍스트 수집 지시(envelope.payload). */
export type EditContextRequestPayload = {
  readonly pickId: string;
  /** FR-03 — Breadcrumb 층 재선택 시 ① componentChain 인덱스(0 = leaf). */
  readonly layerIndex?: number;
  /** FR-15 — 3D 노드 rect 중심 좌표. 있으면 Pick 캐시 대신 이 좌표로 컨텍스트를 재수집한다. */
  readonly point?: { readonly x: number; readonly y: number };
  /** INT-20261206-005146 — 3D 층 비좌표 대상 참조(좌표 재 hit-test 금지). */
  readonly snapshotNode?: SnapshotNodeRef;
};

/** ISOLATED → MAIN 브리지 요청: Pick 좌표(또는 snapshotNode) + ① 결과(선택) + 층 재선택 인덱스(선택). */
export type EditContextBridgeRequest = {
  readonly pickId: string;
  readonly point?: { readonly x: number; readonly y: number };
  readonly snapshotNode?: SnapshotNodeRef;
  readonly reactTarget?: ReactTarget;
  readonly layerIndex?: number;
  /** FR-15 — point/snapshotNode 기반 3D 재수집 시 결과에 reactTarget 을 포함하도록 지시한다. */
  readonly includeTarget?: boolean;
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
  readonly portalBoundaryIndexes: number[];
  readonly targetKeySet: string[];
  /** FR-03 — Breadcrumb 층 재선택(layerIndex) 결과에만 포함된다. */
  readonly reactTarget?: ReactTarget;
  /** FR-11 — 선택된 층 요소의 뷰포트 기준 bounding rect(T-04 2D 하이라이트 이동용). */
  readonly rect?: LayerRect;
  /** INT-20261209-152451 — Playground 초기값용 카탈로그 속성 computed 값(수집된 속성만). */
  readonly catalogComputed?: Readonly<Record<string, string>>;
};

export const EDIT_CONTEXT_ERROR_CODES = [
  'PICK_EXPIRED',
  'SNAPSHOT_NODE_EVICTED',
  'SNAPSHOT_NODE_UNMOUNTED',
] as const;

export type EditContextErrorCode = (typeof EDIT_CONTEXT_ERROR_CODES)[number];

/** FR-3·INT-20261206-005146 — 바인딩 만료/축출/언마운트 시 MAIN 이 회신하는 오류 payload(좌표 폴백 금지). */
export type EditContextErrorResult = {
  readonly pickId: string;
  readonly ok: false;
  readonly error: EditContextErrorCode;
};

export type OverlayPickModePayload = {
  readonly tabId: number;
  readonly enabled: boolean;
};

/** FR-02 — content 가 Pick 종료/취소를 SidePanel 에 알린다(tabId 는 SW 가 보강). */
export type PickStatePayload = {
  readonly tabId?: number;
  readonly enabled: boolean;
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

export type Capture3DSnapshotPayload = {
  readonly mode: Layer3DMode;
  readonly targetPoint?: { readonly x: number; readonly y: number };
  readonly maxDepth?: number;
  readonly maxNodes?: number;
};

export type Snapshot3DResultPayload = {
  readonly snapshot: Layer3DSnapshot;
  /** INT-20261206-005146 — 3D 스냅샷 인스턴스 식별자(snapshot-node 바인딩용). */
  readonly snapshotId?: string;
  /** INT-20261206-005146 — 자기 박스 전용 computed-style 복제 DOM 번들(메모리 전용). */
  readonly cloneBundle?: Layer3DCloneBundle;
  /** E-16 — 캡처 실패 시 그리드 폴백 사유(성공 시 미기록). */
  readonly baseScreenshotError?:
    | 'capture-failed'
    | 'quota'
    | 'unsupported'
    | 'target-tab-not-active'
    | 'permission-expired';
  /** INT-20261209-165953 FR-01 — 캡처 실패 원 오류 요약(≤160자, 제어문자 제거, 메모리 전용). */
  readonly baseScreenshotErrorDetail?: string;
};

export type PrepareCapturePayload = {
  readonly tabId: number;
};

export type RestoreAfterCapturePayload = {
  readonly tabId: number;
};

export type Highlight2DNodePayload = {
  readonly tabId: number;
  readonly nodeId: string | null;
  readonly rect?: LayerRect;
};

export type SnapshotDirtyReason = 'css-edit-rect-changed' | 'scroll' | 'resize';

export type SnapshotDirtyPayload = {
  readonly tabId: number;
  readonly reason: SnapshotDirtyReason;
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

/** INT-20261206-005147 — SidePanel 이 전달하는 가용 화면 영역(screen.avail*). */
export type DetachedWindowWorkArea = {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
};

/** SidePanel → SW — 별도 3D 창 열기(대상 탭당 1개, 기존 창이면 포커스). */
export type OpenDetached3DWindowPayload = {
  readonly tabId: number;
  readonly workArea?: DetachedWindowWorkArea;
  readonly initialViewState?: Layer3DViewState;
};

/** SidePanel·별도 창 → SW — 포커스·닫기·조회. */
export type Detached3DWindowTargetPayload = {
  readonly tabId: number;
};

export const DETACHED_3D_WINDOW_STATUSES = [
  'open',
  'closed',
  'target-closed',
  'target-navigated',
  'target-inactive',
  'permission-expired',
] as const;

export type Detached3DWindowStatus = (typeof DETACHED_3D_WINDOW_STATUSES)[number];

/** SW → SidePanel·별도 창 — 창·대상 탭 수명주기 통지. */
export type Detached3DWindowStatusPayload = {
  readonly tabId: number;
  readonly status: Detached3DWindowStatus;
  readonly popupWindowId?: number;
  readonly targetWindowId?: number;
};

/**
 * 별도 창 → SidePanel — 노드 선택(edit=true 면 편집 초안 생성까지 위임 — D-12 큐 단일화).
 * 별도 창 모드의 SidePanel 은 스냅샷을 구독하지 않으므로, 편집 위임 시 스냅샷 바인딩(snapshotId)과
 * 층 구조(스크린샷·복제 DOM 제외)를 함께 넘긴다.
 */
export type Layer3DWindowSelectedPayload = {
  readonly tabId: number;
  readonly nodeId: string;
  readonly edit?: boolean;
  readonly snapshotId?: string;
  readonly snapshot?: Layer3DSnapshot;
};

export type Detached3DWindowErrorCode = 'INVALID_TAB' | 'WINDOW_CREATE_FAILED' | 'FORBIDDEN_SENDER';

/** OPEN·FOCUS·CLOSE·QUERY 응답. QUERY 는 open 여부를 함께 반환한다. */
export type Detached3DWindowResponse =
  | {
      readonly kind: 'ok';
      readonly popupWindowId?: number;
      readonly reused?: boolean;
      readonly open?: boolean;
      /** QUERY — 별도 창 자신의 조회에 1회 전달되는 SidePanel 뷰 상태. */
      readonly initialViewState?: Layer3DViewState;
    }
  | { readonly kind: 'error'; readonly code: Detached3DWindowErrorCode };

/** INT-20261210-003123 §6.2 — props/computed style 온디맨드 조회 범위. */
export type NodePropsInclude = 'props' | 'props+style' | 'style';

/** 직렬화 항목 종류(9개 리터럴 고정). */
export type NodePropsEntryKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'null'
  | 'undefined'
  | 'function'
  | 'element'
  | 'object'
  | 'array'
  | 'symbol';

export type NodePropsEntry = {
  readonly name: string;
  readonly kind: NodePropsEntryKind;
  readonly preview: string;
  readonly truncated: boolean;
};

/** ISOLATED → MAIN — 선택 노드 1건 props/style 요청. */
export type NodePropsRequestPayload = {
  readonly type: 'node-props-request';
  readonly snapshotId: string;
  readonly nodeId: string;
  readonly include: NodePropsInclude;
};

/** MAIN → ISOLATED — 선택 노드 1건 props/style 결과(include 에 따라 필드 생략). */
export type NodePropsResultPayload = {
  readonly type: 'node-props-result';
  readonly snapshotId: string;
  readonly nodeId: string;
  readonly props?: readonly NodePropsEntry[];
  readonly computedStyle?: Readonly<Record<string, string>>;
  readonly truncated: boolean;
};
