import { normalizeStyleRequest } from '@csspicker/shared';
import type {
  ChangeScope,
  ChangeStatus,
  ChangeWarning,
  CssDeclarationDiff,
  CssValueUnit,
  DocumentTarget,
  DomMoveMutation,
  HoverPinMode,
  PendingChangeDraftInput,
  PseudoState,
  ReactTarget,
  SourceAnchorVerification,
  StyleContext,
  StyleProps,
  WsServerEvent,
} from '@csspicker/shared';
import type { SyncResolved } from '../daemon-client/resync';
import type { HoverPinFallbackReason } from '../hover-pin/chrome-debugger';
import type { PreviewTargets } from '../messages/types';
import type { Baseline } from '../diff/baseline';

// spec §6.2 — SidePanel 로컬 편집 상태(공유 계약 아님). changeId 는 프리뷰 Map 키이며,
// draft 에서는 로컬 UUID(= 전송 시 clientChangeId), 전송 성공 후 데몬 id 로 재키잉된다(B-01).

export type EditItem = {
  readonly changeId: string;
  readonly serverId?: string;
  readonly tabId: number;
  readonly frameId: number;
  readonly origin: string;
  readonly pageUrl: string;
  readonly status: ChangeStatus;
  readonly reactTarget: ReactTarget;
  /** spec §6.1.11 — 비React 단일 HTML 문서 좌표(Fiber 미탐지 pick 에만 존재). */
  readonly documentTarget?: DocumentTarget;
  /** spec §6.1.12 — 스타일 결정 props(allowlist, Fiber 탐지 pick 에만 존재). */
  readonly styleProps?: StyleProps;
  readonly styleContext: StyleContext;
  readonly baseline: Baseline;
  /** 편집 패널의 속성별 입력 원문(property → 사용자 입력). changes 는 여기서 파생한다. */
  readonly edits: Readonly<Record<string, string>>;
  /** 속성별 단위 선택(단위 없는 비수치 속성은 미기록). */
  readonly units: Readonly<Record<string, CssValueUnit>>;
  readonly changes: readonly CssDeclarationDiff[];
  readonly rawCss?: string;
  readonly note?: string;
  readonly styleRequest?: string;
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
  /** INT-20261215-140844 — 변경 유형(미지정 시 'style'). */
  readonly kind?: 'style' | 'dom_move';
  /** INT-20261215-140844 — dom_move mutation 페이로드. */
  readonly domMove?: DomMoveMutation;
  /** INT-20261215-140844 — Undo 로 숨겨진 dom_move 항목(Redo 시 복원). */
  readonly hiddenByUndo?: boolean;
};

/** INT-20261215-140844 — content 측 DOM 이동 Undo/Redo 카운트. */
export type MoveCounts = {
  readonly undoCount: number;
  readonly redoCount: number;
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
};

export const INITIAL_EDIT_STATE: EditState = {
  items: [],
  activeTabId: null,
  showAllTabs: false,
  moveMode: false,
  moveHistoryByTab: {},
  sending: false,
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
  readonly units?: Readonly<Record<string, CssValueUnit>>;
  readonly rawCss?: string;
  readonly note?: string;
  readonly styleRequest?: string;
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
    };

/** EditItem → POST /changes 요청 항목. clientChangeId 는 로컬 changeId 를 그대로 싣는다. */
export const draftInputOf = (item: EditItem): PendingChangeDraftInput => {
  const note = item.note?.trim() ?? '';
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
      mutation: item.domMove,
    };
  }
  const changes = item.changes.map((change) => ({ ...change }));
  const rawCss = item.rawCss?.trim() ?? '';
  // D-06④ — 제어문자 제거·trim 후 비어 있으면 키 생략(미입력 취급)
  const styleRequest = normalizeStyleRequest(item.styleRequest);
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
    ...(item.instanceCount === null ? {} : { instanceCount: item.instanceCount }),
  };
};
