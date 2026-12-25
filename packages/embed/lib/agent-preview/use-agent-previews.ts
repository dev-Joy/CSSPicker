import { useCallback, useEffect, useRef, useState } from 'react';
import { MAX_PREVIEW_FEEDBACK_LENGTH } from '@csspicker/shared';
import type { PreviewPatch, PreviewSession, WsServerEvent } from '@csspicker/shared';
import type { DaemonAdapter } from '../edit-store/daemon-adapter';
import type { EditItem } from '../edit-store/types';
import { AUTH_FAILED_MESSAGE, CHECK_CONNECTION } from '../error-messages';
import {
  FEATURE_MESSAGE_TYPES,
  type AgentPreviewPatch,
  type AgentPreviewResultPayload,
} from '../messages/types';
import { UI_TERMS } from '../ui-terms';

// INT-20261215-143721 — SidePanel 에이전트 라이브 프리뷰 상태 관리 훅.
// WS 이벤트·재동기화로 세션을 복원하고, 다중 시안 전환은 낙관적(NFR-01)으로 Content 에 즉시 반영한다.

export type PreviewDaemonClient = Pick<
  DaemonAdapter,
  'getPreviews' | 'decidePreview' | 'clearPreviews'
>;

export type ReviseNotice = {
  readonly previewId: string;
  readonly title: string;
  readonly feedback: string;
};

export type UseAgentPreviewsOptions = {
  readonly daemon: PreviewDaemonClient;
  readonly sendToContent: (type: string, payload: unknown, tabId: number) => void;
  readonly getActiveTabId: () => number | null;
  readonly getActiveTabOrigin?: () => string | null;
  readonly getEditItems: () => readonly EditItem[];
};

export type AgentPreviewsController = {
  readonly sessions: readonly PreviewSession[];
  readonly resultsByPreviewId: Readonly<Record<string, AgentPreviewResultPayload>>;
  readonly busyId: string | null;
  readonly error: string | null;
  readonly reviseNotice: ReviseNotice | null;
  dismissReviseNotice(): void;
  handleWsEvent(event: WsServerEvent): void;
  handleResync(previews: readonly PreviewSession[]): void;
  handleApplyResult(result: AgentPreviewResultPayload): void;
  selectVariant(previewId: string, variantId: string): Promise<void>;
  approve(previewId: string, variantId?: string): Promise<void>;
  reject(previewId: string): Promise<void>;
  revise(previewId: string, feedback: string): Promise<void>;
  clearPreview(previewId: string): Promise<void>;
};

// 시안은 데몬 메모리에만 있어 데몬을 재시작하면 버튼까지 사라진다.
const PREVIEW_GONE_HINT = '시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요.';

const failureMessage = (
  kind: 'pairing-required' | 'invalid' | 'network',
  failed: string,
  retry: string,
): string =>
  kind === 'pairing-required' ? AUTH_FAILED_MESSAGE : `${failed} ${CHECK_CONNECTION} ${retry}`;

const isVisibleSession = (session: PreviewSession): boolean =>
  session.status === 'active' || session.status === 'approved';

const attachResolvedTargets = (
  patches: readonly PreviewPatch[],
  editItems: readonly EditItem[],
): AgentPreviewPatch[] =>
  patches.map((patch) => {
    if (patch.target.kind !== 'change') {
      return patch;
    }
    const { changeId } = patch.target;
    const matched = editItems.find(
      (item) => item.changeId === changeId || item.serverId === changeId,
    );
    if (matched === undefined) {
      return patch;
    }
    return { ...patch, resolvedTargets: matched.previewTargets };
  });

const variantIdOf = (session: PreviewSession): string =>
  session.status === 'approved'
    ? (session.approvedVariantId ?? session.activeVariantId)
    : session.activeVariantId;

export const useAgentPreviews = (options: UseAgentPreviewsOptions): AgentPreviewsController => {
  const [sessions, setSessions] = useState<readonly PreviewSession[]>([]);
  const [resultsByPreviewId, setResultsByPreviewId] = useState<
    Readonly<Record<string, AgentPreviewResultPayload>>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reviseNotice, setReviseNotice] = useState<ReviseNotice | null>(null);

  const sessionsRef = useRef(sessions);
  const optionsRef = useRef(options);

  useEffect(() => {
    sessionsRef.current = sessions;
  }, [sessions]);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const pushVariantToContent = useCallback((session: PreviewSession, variantId: string): void => {
    const variant = session.variants.find((entry) => entry.variantId === variantId);
    const activeTabId = optionsRef.current.getActiveTabId();
    // E-08 — 다른 탭·다른 origin 의 프리뷰 세션은 현재 탭 Content 에 주입하지 않는다.
    if (session.tabId !== undefined && activeTabId !== null && session.tabId !== activeTabId) {
      return;
    }
    const activeOrigin = optionsRef.current.getActiveTabOrigin?.() ?? null;
    if (session.origin !== undefined && activeOrigin !== null && session.origin !== activeOrigin) {
      return;
    }
    const tabId = session.tabId ?? activeTabId;
    if (variant === undefined || tabId === null) {
      return;
    }
    const patches = attachResolvedTargets(variant.patches, optionsRef.current.getEditItems());
    optionsRef.current.sendToContent(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
      {
        tabId,
        previewId: session.previewId,
        variantId: variant.variantId,
        patches,
      },
      tabId,
    );
  }, []);

  const clearFromContent = useCallback((previewId?: string, tabId?: number): void => {
    const resolvedTabId = tabId ?? optionsRef.current.getActiveTabId();
    if (resolvedTabId === null) {
      return;
    }
    optionsRef.current.sendToContent(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_CLEAR,
      {
        tabId: resolvedTabId,
        ...(previewId === undefined ? {} : { previewId }),
      },
      resolvedTabId,
    );
  }, []);

  const syncSessions = useCallback(
    (incoming: readonly PreviewSession[]): void => {
      const visible = incoming.filter(isVisibleSession);
      const prevIds = new Set(sessionsRef.current.map((session) => session.previewId));
      const nextIds = new Set(visible.map((session) => session.previewId));

      for (const prev of sessionsRef.current) {
        if (!nextIds.has(prev.previewId)) {
          clearFromContent(prev.previewId, prev.tabId);
        }
      }

      if (
        visible.some((session) => session.status === 'active' && !prevIds.has(session.previewId))
      ) {
        setReviseNotice(null);
      }

      sessionsRef.current = visible;
      setSessions(visible);
      setResultsByPreviewId((prev) => {
        let changed = false;
        const next: Record<string, AgentPreviewResultPayload> = {};
        for (const [id, result] of Object.entries(prev)) {
          if (nextIds.has(id)) {
            next[id] = result;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });

      for (const session of visible) {
        pushVariantToContent(session, variantIdOf(session));
      }
    },
    [clearFromContent, pushVariantToContent],
  );

  const refreshFromDaemon = useCallback(async (): Promise<void> => {
    const outcome = await optionsRef.current.daemon.getPreviews();
    if (outcome.kind === 'ok') {
      syncSessions(outcome.previews);
    }
  }, [syncSessions]);

  const handleWsEvent = useCallback(
    (event: WsServerEvent): void => {
      switch (event.type) {
        case 'preview:created':
          setReviseNotice(null);
          void refreshFromDaemon();
          return;
        case 'preview:updated':
        case 'preview:decided':
          void refreshFromDaemon();
          return;
        case 'preview:cleared': {
          const cleared = new Set(event.payload.previewIds);
          for (const previewId of cleared) {
            const existing = sessionsRef.current.find((entry) => entry.previewId === previewId);
            clearFromContent(previewId, event.payload.tabId ?? existing?.tabId);
          }
          const remaining = sessionsRef.current.filter((entry) => !cleared.has(entry.previewId));
          sessionsRef.current = remaining;
          setSessions(remaining);
          setResultsByPreviewId((prev) => {
            const next: Record<string, AgentPreviewResultPayload> = {};
            for (const [id, result] of Object.entries(prev)) {
              if (!cleared.has(id)) {
                next[id] = result;
              }
            }
            return next;
          });
          void refreshFromDaemon();
          return;
        }
        default:
          return;
      }
    },
    [clearFromContent, refreshFromDaemon],
  );

  const handleResync = useCallback(
    (previews: readonly PreviewSession[]): void => {
      syncSessions(previews);
    },
    [syncSessions],
  );

  const handleApplyResult = useCallback((result: AgentPreviewResultPayload): void => {
    setResultsByPreviewId((prev) => ({ ...prev, [result.previewId]: result }));
  }, []);

  const selectVariant = useCallback(
    async (previewId: string, variantId: string): Promise<void> => {
      const current = sessionsRef.current.find((entry) => entry.previewId === previewId);
      if (current === undefined || current.status !== 'active') {
        return;
      }
      setError(null);
      // NFR-01 — 낙관적 로컬 전환 + 즉시 Content 반영 후 데몬 동기화.
      const optimistic: PreviewSession = { ...current, activeVariantId: variantId };
      const nextSessions = sessionsRef.current.map((entry) =>
        entry.previewId === previewId ? optimistic : entry,
      );
      sessionsRef.current = nextSessions;
      setSessions(nextSessions);
      pushVariantToContent(optimistic, variantId);

      const outcome = await optionsRef.current.daemon.decidePreview(previewId, {
        action: 'select',
        variantId,
      });
      if (outcome.kind === 'ok') {
        const updated = sessionsRef.current.map((entry) =>
          entry.previewId === previewId ? outcome.preview : entry,
        );
        sessionsRef.current = updated;
        setSessions(updated);
        return;
      }
      if (outcome.kind === 'conflict' || outcome.kind === 'not-found') {
        await refreshFromDaemon();
        return;
      }
      setError(
        failureMessage(
          outcome.kind,
          '바꾼 시안을 저장하지 못했습니다.',
          `시안을 다시 누르세요. ${PREVIEW_GONE_HINT}`,
        ),
      );
    },
    [pushVariantToContent, refreshFromDaemon],
  );

  const approve = useCallback(
    async (previewId: string, variantId?: string): Promise<void> => {
      const current = sessionsRef.current.find((entry) => entry.previewId === previewId);
      const targetVariantId = variantId ?? current?.activeVariantId;
      setBusyId(previewId);
      setError(null);
      try {
        const outcome = await optionsRef.current.daemon.decidePreview(previewId, {
          action: 'approve',
          ...(targetVariantId === undefined ? {} : { variantId: targetVariantId }),
        });
        if (outcome.kind === 'ok') {
          const updated = sessionsRef.current.map((entry) =>
            entry.previewId === previewId ? outcome.preview : entry,
          );
          sessionsRef.current = updated;
          setSessions(updated);
          return;
        }
        if (outcome.kind === 'conflict' || outcome.kind === 'not-found') {
          await refreshFromDaemon();
          return;
        }
        setError(
          failureMessage(
            outcome.kind,
            '시안을 확정하지 못했습니다.',
            `'마음에 듦 → 소스 반영'을 다시 누르세요. ${PREVIEW_GONE_HINT}`,
          ),
        );
      } finally {
        setBusyId(null);
      }
    },
    [refreshFromDaemon],
  );

  const removeSessionLocally = useCallback((previewId: string): void => {
    const remaining = sessionsRef.current.filter((entry) => entry.previewId !== previewId);
    sessionsRef.current = remaining;
    setSessions(remaining);
    setResultsByPreviewId((prev) => {
      if (!(previewId in prev)) {
        return prev;
      }
      const next = { ...prev };
      delete next[previewId];
      return next;
    });
  }, []);

  const reject = useCallback(
    async (previewId: string): Promise<void> => {
      const current = sessionsRef.current.find((entry) => entry.previewId === previewId);
      clearFromContent(previewId, current?.tabId);
      setBusyId(previewId);
      setError(null);
      try {
        const outcome = await optionsRef.current.daemon.decidePreview(previewId, {
          action: 'reject',
        });
        if (outcome.kind === 'ok') {
          removeSessionLocally(previewId);
          return;
        }
        if (outcome.kind === 'conflict' || outcome.kind === 'not-found') {
          await refreshFromDaemon();
          return;
        }
        setError(
          failureMessage(
            outcome.kind,
            '시안을 되돌리지 못했습니다.',
            `'${UI_TERMS.undo}'를 다시 누르세요.`,
          ),
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFromContent, refreshFromDaemon, removeSessionLocally],
  );

  const revise = useCallback(
    async (previewId: string, feedback: string): Promise<void> => {
      const trimmed = feedback.trim();
      if (trimmed.length === 0) {
        setError('수정 요청 내용을 입력하세요.');
        return;
      }
      const current = sessionsRef.current.find((entry) => entry.previewId === previewId);
      setBusyId(previewId);
      setError(null);
      try {
        const outcome = await optionsRef.current.daemon.decidePreview(previewId, {
          action: 'revise',
          feedback: trimmed,
        });
        if (outcome.kind === 'ok') {
          setReviseNotice({
            previewId,
            title: current?.title ?? outcome.preview.title,
            feedback: trimmed,
          });
          clearFromContent(previewId, current?.tabId);
          removeSessionLocally(previewId);
          return;
        }
        if (outcome.kind === 'conflict' || outcome.kind === 'not-found') {
          await refreshFromDaemon();
          return;
        }
        setError(
          outcome.kind === 'invalid'
            ? `수정 피드백을 보내지 못했습니다. ${MAX_PREVIEW_FEEDBACK_LENGTH.toLocaleString('en-US')}자 이하로 줄여 '조금만 더 수정'에 다시 입력하세요.`
            : failureMessage(
                outcome.kind,
                '수정 피드백을 보내지 못했습니다.',
                `'조금만 더 수정'을 눌러 내용을 다시 입력하세요. ${PREVIEW_GONE_HINT}`,
              ),
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFromContent, refreshFromDaemon, removeSessionLocally],
  );

  const clearPreview = useCallback(
    async (previewId: string): Promise<void> => {
      const current = sessionsRef.current.find((entry) => entry.previewId === previewId);
      clearFromContent(previewId, current?.tabId);
      setBusyId(previewId);
      setError(null);
      try {
        const outcome = await optionsRef.current.daemon.clearPreviews([previewId]);
        if (outcome.kind === 'ok') {
          removeSessionLocally(previewId);
          return;
        }
        setError(
          failureMessage(
            outcome.kind,
            `${UI_TERMS.preview}를 닫지 못했습니다.`,
            `'${UI_TERMS.preview} 닫기'를 다시 누르세요.`,
          ),
        );
      } finally {
        setBusyId(null);
      }
    },
    [clearFromContent, removeSessionLocally],
  );

  const dismissReviseNotice = useCallback((): void => {
    setReviseNotice(null);
  }, []);

  return {
    sessions,
    resultsByPreviewId,
    busyId,
    error,
    reviseNotice,
    dismissReviseNotice,
    handleWsEvent,
    handleResync,
    handleApplyResult,
    selectVariant,
    approve,
    reject,
    revise,
    clearPreview,
  };
};
