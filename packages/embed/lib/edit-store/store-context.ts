import { createContext } from 'react';
import type { WsServerEvent } from '@csspicker/shared';
import type { SyncResolved } from '../daemon-client/resync';
import type { SendDraftsResult } from './batch';
import type { DraftPatch, EditAction, EditItem, EditState } from './types';

// spec §6.2 — SidePanel 편집 스토어 컨텍스트. 컴포넌트 파일과 분리해 fast-refresh 대상이 아니다.
// 스토어는 상태·부수효과(프리뷰·전송·WS)를 하나의 진입점으로 노출한다.

export type ProjectRootActionOutcome =
  | { readonly kind: 'ok' }
  | { readonly kind: 'error'; readonly message: string };

export type EditStore = {
  readonly state: EditState;
  /** 활성 탭 필터가 적용된 목록(전체 탭 보기 시 전체). */
  readonly visibleItems: readonly EditItem[];
  dispatch(action: EditAction): void;
  setActiveTab(tabId: number | null): void;
  handleTabRemoved(tabId: number): void;
  updateDraft(changeId: string, patch: DraftPatch): void;
  togglePreview(changeId: string, enabled: boolean): void;
  confirmInstance(changeId: string): void;
  removeItem(changeId: string): void;
  toggleAllTabs(): void;
  toggleDraftSelected(changeId: string, selected: boolean): void;
  selectAllDrafts(selected: boolean, tabId?: number): void;
  resetTab(tabId?: number): void;
  sendPending(tabId?: number, targetIds?: readonly string[]): Promise<SendDraftsResult>;
  undo(item: EditItem): Promise<void>;
  forceReleaseClaimed(item: EditItem): Promise<void>;
  resendUnknown(item: EditItem): void;
  onDaemonEvent(event: WsServerEvent): void;
  onSyncResolved(resolved: SyncResolved): void;
  getLocalUnresolvedIds(): readonly string[];
  refreshProjectRoots(): Promise<void>;
  loadRootCandidates(origin: string): Promise<void>;
  bindRoot(origin: string, projectRoot: string): Promise<ProjectRootActionOutcome>;
  releaseRoot(origin: string): Promise<ProjectRootActionOutcome>;
};

export const EditStoreContext = createContext<EditStore | null>(null);
