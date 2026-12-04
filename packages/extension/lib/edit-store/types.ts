import type {
  ChangeStatus,
  ChangeWarning,
  CssDeclarationDiff,
  PendingChangeDraftInput,
  ReactTarget,
  StyleContext,
  WsServerEvent,
} from '@csspicker/shared';
import type { SyncResolved } from '../daemon-client/resync';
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
  readonly styleContext: StyleContext;
  readonly baseline: Baseline;
  readonly changes: readonly CssDeclarationDiff[];
  readonly rawCss?: string;
  readonly note?: string;
  readonly instanceCount: number | null;
  readonly instanceCountTruncated?: boolean;
  readonly instanceConfirmed: boolean;
  readonly previewEnabled: boolean;
  readonly previewTargets: PreviewTargets;
  readonly definitionLocationText?: string;
  readonly skipReason?: string;
  readonly warnings?: readonly ChangeWarning[];
  readonly unknownAfterSync?: boolean;
  readonly detachedTarget?: boolean;
  readonly forceReleaseOpen?: boolean;
};

export type EditState = {
  readonly items: readonly EditItem[];
  readonly activeTabId: number | null;
  readonly showAllTabs: boolean;
};

export const INITIAL_EDIT_STATE: EditState = {
  items: [],
  activeTabId: null,
  showAllTabs: false,
};

/** POST /changes 응답의 clientChangeId 짝짓기 결과(B-01 — 응답 순서 비의존). */
export type SendPair = {
  readonly fromId: string;
  readonly toId: string;
  readonly serverId: string;
  readonly definitionLocationText?: string;
};

export type EditAction =
  | { readonly type: 'draft/add'; readonly item: EditItem }
  | { readonly type: 'draft/resetTab'; readonly tabId: number }
  | { readonly type: 'send/success'; readonly pairs: readonly SendPair[] }
  | { readonly type: 'ws/event'; readonly event: WsServerEvent }
  | { readonly type: 'sync/resolved'; readonly resolved: SyncResolved }
  | { readonly type: 'tab/removed'; readonly tabId: number }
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
    };

/** EditItem → POST /changes 요청 항목. clientChangeId 는 로컬 changeId 를 그대로 싣는다. */
export const draftInputOf = (item: EditItem): PendingChangeDraftInput => {
  const changes = item.changes.map((change) => ({ ...change }));
  return {
    clientChangeId: item.changeId,
    origin: item.origin,
    pageUrl: item.pageUrl,
    tabId: item.tabId,
    reactTarget: item.reactTarget,
    styleContext: item.styleContext,
    changes,
    ...(item.rawCss === undefined ? {} : { rawCss: item.rawCss }),
    ...(item.note === undefined ? {} : { note: item.note }),
    ...(item.instanceCount === null ? {} : { instanceCount: item.instanceCount }),
  };
};
