import {
  MAX_SOURCE_PATH_HINTS,
  MAX_SOURCE_PATH_HINT_LENGTH,
  normalizeStyleRequest,
} from '@csspicker/shared';
import type {
  ChangeScope,
  ChangeStatus,
  ChangeWarning,
  CssDeclarationDiff,
  CssValueUnit,
  DocumentTarget,
  DomMoveMutation,
  HoverPinMode,
  ParentChange,
  PendingChangeDraftInput,
  ProjectRootBinding,
  ProjectRootCandidate,
  ProjectRootResolutionSummary,
  PseudoState,
  ReactTarget,
  SourceAnchorVerification,
  StructuredParentInput,
  StructuredRequest,
  StyleContext,
  StyleProps,
  TextChange,
  WsServerEvent,
} from '@csspicker/shared';
import type { SyncResolved } from '../daemon-client/resync';
import type { HoverPinFallbackReason } from '../hover-pin/chrome-debugger';
import type { LayoutAxis } from '../layout/resolve-layout';
import type { PreviewTargets } from '../messages/types';
import type { Baseline } from '../diff/baseline';
import type { ConfirmedStructured } from '../style-request/structured-requests';
import type { ConfirmedParent } from '../style-request/use-style-request-preview';
import { styleReferenceOf, type StyleReferenceDraft } from '../style-copy/compose-reference-edits';

// spec §6.2 — SidePanel 로컬 편집 상태(공유 계약 아님). changeId 는 프리뷰 Map 키이며,
// draft 에서는 로컬 UUID(= 전송 시 clientChangeId), 전송 성공 후 데몬 id 로 재키잉된다(B-01).

export type ParentTarget = Pick<ParentChange, 'reactTarget' | 'documentTarget'> & {
  readonly baseline: Baseline;
};

export type EditItem = {
  readonly changeId: string;
  readonly serverId?: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly origin: string;
  readonly pageUrl: string;
  readonly status: ChangeStatus;
  readonly reactTarget: ReactTarget;
  /** 재검증이 reactTarget 을 소스 경로로 바꾸기 전의 요소 식별자. 같은 요소를 고친 항목을 찾는 데 쓴다. */
  readonly pickedPlace?: string;
  /** spec §6.1.11 — 비React 단일 HTML 문서 좌표(Fiber 미탐지 pick 에만 존재). */
  readonly documentTarget?: DocumentTarget;
  /** spec §6.1.12 — 스타일 결정 props(allowlist, Fiber 탐지 pick 에만 존재). */
  readonly styleProps?: StyleProps;
  readonly styleContext: StyleContext;
  readonly baseline: Baseline;
  /** 선택할 때 걸려 있던 다른 항목의 미리보기를 걷고 읽은 처음 배치. 확정한 배치의 비교에만 쓴다. */
  readonly layoutBaseline?: Baseline;
  /** 편집 패널의 속성별 입력 원문(property → 사용자 입력). changes 는 여기서 파생한다. */
  readonly edits: Readonly<Record<string, string>>;
  /** 미리보기 확정으로 들어온 배치 속성. 처음 값인지 화면 값과 비교한다. */
  readonly layoutEdits?: readonly string[];
  /** INT-20261225-011039 — 변수를 쓴 선언(`color: var(--x)`)과 확정할 때 화면에서 계산한 색. */
  readonly tokenValues?: Readonly<Record<string, string>>;
  /** `edits` 중 선택 요소를 한쪽으로 밀어 넣은 속성과 그 방향. 직접 고치면 빠진다. */
  readonly placed?: Readonly<Record<string, LayoutAxis>>;
  /** 속성별 단위 선택(단위 없는 비수치 속성은 미기록). */
  readonly units: Readonly<Record<string, CssValueUnit>>;
  readonly changes: readonly CssDeclarationDiff[];
  readonly rawCss?: string;
  readonly note?: string;
  readonly styleRequest?: string;
  /** INT-20261225-011037 — 스타일을 가져온 기준 요소. */
  readonly styleReference?: StyleReferenceDraft;
  /** INT-20261225-011031 — 직계 부모의 위치와 처음 값. 없으면 부모 변경을 저장할 수 없다. */
  readonly parentTarget?: ParentTarget;
  readonly parentChange?: ParentChange;
  /** INT-20261225-011034 — 확정한 화면 크기·위치 요청. 부모를 바꾸는 요청이 있을 때만 부모 위치가 있다. */
  readonly structuredRequests?: readonly StructuredRequest[];
  readonly structuredParent?: StructuredParentInput;
  /** 상태별로 나눠 만든 항목의 출처. 이 화면에서만 쓰고 전송하지 않는다. */
  readonly derivedFrom?: { readonly changeId: string; readonly state: PseudoState };
  readonly instanceCount: number | null;
  readonly instanceCountTruncated?: boolean;
  /** E-12 — Pick 시점 root font-size(px). rem 환산 기준. */
  readonly rootFontSizePx?: number;
  readonly instanceConfirmed: boolean;
  readonly previewEnabled: boolean;
  readonly previewTargets: PreviewTargets;
  readonly definitionLocationText?: string;
  readonly skipReason?: string;
  readonly warnings?: readonly ChangeWarning[];
  readonly verification?: SourceAnchorVerification;
  readonly unknownAfterSync?: boolean;
  readonly detachedTarget?: boolean;
  /** E-02 — CORS 로 복제하지 못한 `:hover` 시트 수(비차단 경고 배지). */
  readonly hoverPinBlockedCount?: number;
  readonly forceReleaseOpen?: boolean;
  /** FR-09 — 마지막 hover 고정 폴백 사유(비차단 배지). */
  readonly hoverPinFallbackReason?: HoverPinFallbackReason;
  /** INT-20261215-140844 · INT-20261225-011038 — 변경 유형(미지정 시 'style'). */
  readonly kind?: 'style' | 'dom_move' | 'text_change';
  /** INT-20261215-140844 — dom_move mutation 페이로드. */
  readonly domMove?: DomMoveMutation;
  /** INT-20261225-011038 — 확정한 글자 변경 페이로드. */
  readonly textChange?: TextChange;
  /** INT-20261225-011038 — 입력란의 미확정 글자 구절(전송 차단용, 전송하지 않음). */
  readonly textPhrase?: string;
  /** INT-20261215-140844 — Undo 로 숨겨진 dom_move 항목(Redo 시 복원). */
  readonly hiddenByUndo?: boolean;
};

/** INT-20261215-140844 — content 측 DOM 이동 Undo/Redo 카운트. */
export type MoveCounts = {
  readonly undoCount: number;
  readonly redoCount: number;
};

/** INT-20261217-182318 — Origin별 루트 후보 조회 상태. */
export type ProjectRootCandidatesState = {
  readonly origin: string;
  readonly resolution?: ProjectRootResolutionSummary;
  readonly candidates: readonly ProjectRootCandidate[];
  readonly loading: boolean;
  readonly error?: string;
};

/** INT-20261217-182318 — 프로젝트 루트 바인딩·후보 상태. */
export type ProjectRootsState = {
  readonly bindings: readonly ProjectRootBinding[];
  readonly bindingsLoading: boolean;
  readonly bindingsError?: string;
  readonly candidatesByOrigin: Readonly<Record<string, ProjectRootCandidatesState>>;
};

export const INITIAL_PROJECT_ROOTS_STATE: ProjectRootsState = {
  bindings: [],
  bindingsLoading: false,
  candidatesByOrigin: {},
};

export type EditState = {
  readonly items: readonly EditItem[];
  readonly activeTabId: number | null;
  readonly showAllTabs: boolean;
  readonly moveMode: boolean;
  /** FR-09.3 — 탭별 이동 히스토리 카운트(키 부재 = 0). */
  readonly moveHistoryByTab: Readonly<Record<number, MoveCounts>>;
  /** FR-09.2 — 전송 in-flight. dom_move Undo·Redo·개별 삭제·Reset 을 잠근다. */
  readonly sending: boolean;
  /** INT-20261231-135323 — 명시적으로 선택 해제한 draft changeId 집합(기본값 [] = 새 초안 기본 체크). */
  readonly unselectedDraftIds: readonly string[];
  readonly projectRoots?: ProjectRootsState;
};

export const INITIAL_EDIT_STATE: EditState = {
  items: [],
  activeTabId: null,
  showAllTabs: false,
  moveMode: false,
  moveHistoryByTab: {},
  sending: false,
  unselectedDraftIds: [],
  projectRoots: INITIAL_PROJECT_ROOTS_STATE,
};

/** POST /changes 응답의 clientChangeId 짝짓기 결과(B-01 — 응답 순서 비의존). */
export type SendPair = {
  readonly fromId: string;
  readonly toId: string;
  readonly serverId: string;
  readonly definitionLocationText?: string;
  /** 데몬이 부착한 경고(protected-area·definition-location-unresolved 등)를 항목 배지로 전달. */
  readonly warnings?: readonly ChangeWarning[];
  readonly verification?: SourceAnchorVerification;
};

/** 편집 패널 입력 변경 patch. edits/units 가 있으면 changes 를 기준선과 대조해 재계산한다. */
export type DraftPatch = {
  readonly edits?: Readonly<Record<string, string>>;
  /** true 면 edits 를 기존 값에 병합하지 않고 속성 순서까지 통째로 바꾼다. */
  readonly replaceEdits?: boolean;
  /** 미리보기 확정이면 true. edits 를 기존 속성 뒤로 옮긴다(나중에 확정한 속성이 shorthand 와 겹칠 때 이긴다). */
  readonly appendEdits?: boolean;
  readonly placed?: Readonly<Record<string, LayoutAxis>>;
  readonly tokenValues?: Readonly<Record<string, string>>;
  readonly units?: Readonly<Record<string, CssValueUnit>>;
  readonly rawCss?: string;
  readonly note?: string;
  readonly styleRequest?: string;
  readonly textChange?: TextChange;
  /** null 이면 미확정 글자 구절 표시를 지운다. */
  readonly textPhrase?: string | null;
  /** null 이면 기준 정보를 지운다. */
  readonly styleReference?: StyleReferenceDraft | null;
  /** 부모 값을 더한다. null 이면 부모 변경을 지운다. */
  readonly parent?: ConfirmedParent | null;
  /** 화면 크기·위치 요청을 통째로 바꾼다. null 이면 지운다. */
  readonly structured?: ConfirmedStructured | null;
  readonly pseudoState?: PseudoState;
  readonly scope?: ChangeScope;
  readonly hoverPinMode?: HoverPinMode;
  /** null 이면 배지를 지운다(새 시도 성공 시). */
  readonly hoverPinFallbackReason?: HoverPinFallbackReason | null;
  /** E-14 — PREVIEW_SET_RESULT 의 타깃 분리 여부(마킹 성공 시 false). */
  readonly detachedTarget?: boolean;
  /** E-02 — CORS 복제 실패 시트 수. */
  readonly hoverPinBlockedCount?: number;
};

export type EditAction =
  | { readonly type: 'draft/add'; readonly item: EditItem }
  | { readonly type: 'draft/update'; readonly changeId: string; readonly patch: DraftPatch }
  | { readonly type: 'item/update'; readonly changeId: string; readonly patch: DraftPatch }
  /** PREVIEW_SET_RESULT 등 프리뷰 재전송이 필요 없는 메타 갱신(detachedTarget·hover 배지). */
  | { readonly type: 'item/updateMeta'; readonly changeId: string; readonly patch: DraftPatch }
  | { readonly type: 'draft/resetTab'; readonly tabId: number }
  | { readonly type: 'draft/toggleSelect'; readonly changeId: string; readonly selected: boolean }
  | { readonly type: 'draft/selectAll'; readonly tabId: number; readonly selected: boolean }
  | { readonly type: 'send/success'; readonly pairs: readonly SendPair[] }
  | { readonly type: 'ws/event'; readonly event: WsServerEvent }
  | { readonly type: 'sync/resolved'; readonly resolved: SyncResolved }
  | { readonly type: 'tab/removed'; readonly tabId: number }
  | { readonly type: 'tab/navigated'; readonly tabId: number }
  | { readonly type: 'tab/activated'; readonly tabId: number }
  | { readonly type: 'view/toggleAllTabs' }
  | { readonly type: 'item/togglePreview'; readonly changeId: string; readonly enabled: boolean }
  | { readonly type: 'item/remove'; readonly changeId: string }
  | { readonly type: 'item/confirmInstance'; readonly changeId: string }
  | { readonly type: 'item/claimed'; readonly changeId: string }
  | {
      readonly type: 'item/forceReleaseOpen';
      readonly changeId: string;
      readonly open: boolean;
    }
  | { readonly type: 'send/start' }
  | { readonly type: 'send/end' }
  | { readonly type: 'domMove/setMode'; readonly enabled: boolean }
  | {
      readonly type: 'domMove/historyUpdated';
      readonly tabId: number;
      readonly undoCount: number;
      readonly redoCount: number;
      readonly revertedMoveId?: string;
      readonly reappliedMoveId?: string;
    }
  | { readonly type: 'projectRoots/loadStart' }
  | { readonly type: 'projectRoots/loaded'; readonly bindings: readonly ProjectRootBinding[] }
  | { readonly type: 'projectRoots/loadFailed'; readonly message: string }
  | { readonly type: 'projectRootCandidates/loadStart'; readonly origin: string }
  | {
      readonly type: 'projectRootCandidates/loaded';
      readonly origin: string;
      readonly resolution: ProjectRootResolutionSummary;
      readonly candidates: readonly ProjectRootCandidate[];
    }
  | {
      readonly type: 'projectRootCandidates/loadFailed';
      readonly origin: string;
      readonly message: string;
    };

type SourceLocationHint = { readonly rawFile?: string; readonly file: string };
type NullableLocationHint = SourceLocationHint | null | undefined;

const pushLocationHints = (out: string[], location: NullableLocationHint): void => {
  if (location === null || location === undefined) {
    return;
  }
  if (location.rawFile !== undefined) {
    out.push(location.rawFile);
  }
  out.push(location.file);
};

/** INT-20261217-182318 — 페이지가 관측한 원시 소스 경로 힌트를 상한·중복 제거해 모은다. */
const sourcePathHintsOf = (item: EditItem): string[] => {
  const raw: string[] = [];
  pushLocationHints(raw, item.reactTarget.location);
  for (const node of item.reactTarget.componentChain) {
    pushLocationHints(raw, node.location);
    pushLocationHints(raw, node.definitionLocation);
  }
  pushLocationHints(raw, item.parentChange?.reactTarget.location);
  pushLocationHints(raw, item.structuredParent?.reactTarget.location);
  if (item.kind === 'dom_move' && item.domMove !== undefined) {
    pushLocationHints(raw, item.domMove.movedElementSource);
    pushLocationHints(raw, item.domMove.referenceElementSource);
    pushLocationHints(raw, item.domMove.movedReactTarget?.location);
    pushLocationHints(raw, item.domMove.referenceReactTarget?.location);
  }

  const hints: string[] = [];
  const seen = new Set<string>();
  for (const candidate of raw) {
    const trimmed = candidate.trim();
    if (trimmed.length === 0) {
      continue;
    }
    const bounded = trimmed.slice(0, MAX_SOURCE_PATH_HINT_LENGTH);
    if (seen.has(bounded)) {
      continue;
    }
    seen.add(bounded);
    hints.push(bounded);
    if (hints.length >= MAX_SOURCE_PATH_HINTS) {
      break;
    }
  }
  return hints;
};

/** EditItem → POST /changes 요청 항목. clientChangeId 는 로컬 changeId 를 그대로 싣는다. */
export const draftInputOf = (item: EditItem): PendingChangeDraftInput => {
  const note = item.note?.trim() ?? '';
  const sourcePathHints = sourcePathHintsOf(item);
  const hintField = sourcePathHints.length === 0 ? {} : { sourcePathHints };
  if (item.kind === 'dom_move' && item.domMove !== undefined) {
    return {
      kind: 'dom_move',
      clientChangeId: item.changeId,
      origin: item.origin,
      pageUrl: item.pageUrl,
      tabId: item.tabId,
      reactTarget: item.reactTarget,
      ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
      ...(note.length === 0 ? {} : { note: item.note }),
      ...hintField,
      mutation: item.domMove,
    };
  }
  if (item.kind === 'text_change' && item.textChange !== undefined) {
    return {
      kind: 'text_change',
      clientChangeId: item.changeId,
      origin: item.origin,
      pageUrl: item.pageUrl,
      tabId: item.tabId,
      reactTarget: item.reactTarget,
      ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
      ...(note.length === 0 ? {} : { note: item.note }),
      ...(item.instanceCount === null ? {} : { instanceCount: item.instanceCount }),
      ...hintField,
      textChange: item.textChange,
    };
  }
  const changes = item.changes.map((change) => ({ ...change }));
  const rawCss = item.rawCss?.trim() ?? '';
  // D-06④ — 제어문자 제거·trim 후 비어 있으면 키 생략(미입력 취급)
  const styleRequest = normalizeStyleRequest(item.styleRequest);
  const styleReference = styleReferenceOf(item)?.reference;
  return {
    clientChangeId: item.changeId,
    origin: item.origin,
    pageUrl: item.pageUrl,
    tabId: item.tabId,
    reactTarget: item.reactTarget,
    ...(item.documentTarget === undefined ? {} : { documentTarget: item.documentTarget }),
    ...(item.styleProps === undefined ? {} : { styleProps: item.styleProps }),
    styleContext: item.styleContext,
    changes,
    ...(rawCss.length === 0 ? {} : { rawCss: item.rawCss }),
    ...(note.length === 0 ? {} : { note: item.note }),
    ...(styleRequest === undefined ? {} : { styleRequest }),
    ...(styleReference === undefined ? {} : { styleReference }),
    ...(item.parentChange === undefined ? {} : { parentChange: item.parentChange }),
    ...(item.structuredRequests === undefined
      ? {}
      : { structuredRequests: item.structuredRequests.map((request) => ({ ...request })) }),
    ...(item.structuredParent === undefined ? {} : { structuredParent: item.structuredParent }),
    ...hintField,
    ...(item.instanceCount === null ? {} : { instanceCount: item.instanceCount }),
  };
};
