import { act, createElement, useEffect } from 'react';
import type { PreviewSession } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FEATURE_MESSAGE_TYPES } from '../messages/types';
import { cleanupDom, render } from '../testing/render';
import {
  useAgentPreviews,
  type AgentPreviewsController,
  type PreviewDaemonClient,
  type UseAgentPreviewsOptions,
} from './use-agent-previews';

const makeSession = (overrides: Partial<PreviewSession> = {}): PreviewSession => ({
  previewId: 'prev-1',
  title: '카드 그림자 시안',
  variants: [
    {
      variantId: 'v1',
      label: '안 1',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 8px rgba(0,0,0,0.1)' }],
        },
      ],
    },
  ],
  activeVariantId: 'v1',
  status: 'active',
  createdAt: '2026-12-15T06:00:00.000Z',
  updatedAt: '2026-12-15T06:00:00.000Z',
  expiresAt: '2026-12-15T06:30:00.000Z',
  ...overrides,
});

const mountHook = (
  options: UseAgentPreviewsOptions,
): { readonly current: () => AgentPreviewsController } => {
  let latest: AgentPreviewsController | null = null;
  function Harness() {
    const controller = useAgentPreviews(options);
    useEffect(() => {
      latest = controller;
    });
    return null;
  }
  render(createElement(Harness));
  return {
    current: () => {
      if (latest === null) {
        throw new Error('hook not mounted');
      }
      return latest;
    },
  };
};

afterEach(() => {
  cleanupDom();
});

describe('useAgentPreviews', () => {
  it('skips AGENT_PREVIEW_SET when session.origin mismatches active tab origin and sends when it matches (E-08)', () => {
    const sendToContent = vi.fn();
    const daemon: PreviewDaemonClient = {
      getPreviews: vi.fn(async () => ({ kind: 'ok' as const, previews: [] })),
      decidePreview: vi.fn(async () => ({ kind: 'network' as const })),
      clearPreviews: vi.fn(async () => ({
        kind: 'ok' as const,
        clearedIds: [],
        notFoundIds: [],
      })),
    };

    const hook = mountHook({
      daemon,
      sendToContent,
      getActiveTabId: () => 10,
      getActiveTabOrigin: () => 'http://localhost:5173',
      getEditItems: () => [],
    });

    act(() => {
      hook.current().handleResync([makeSession({ origin: 'http://localhost:3000' })]);
    });
    expect(sendToContent).not.toHaveBeenCalledWith(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
      expect.anything(),
      expect.anything(),
    );

    act(() => {
      hook.current().handleResync([makeSession({ origin: 'http://localhost:5173' })]);
    });
    expect(sendToContent).toHaveBeenCalledWith(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
      expect.objectContaining({ tabId: 10, previewId: 'prev-1', variantId: 'v1' }),
      10,
    );
  });

  it('skips AGENT_PREVIEW_SET when session.tabId mismatches active tabId and sends when it matches (E-08)', () => {
    const sendToContent = vi.fn();
    const daemon: PreviewDaemonClient = {
      getPreviews: vi.fn(async () => ({ kind: 'ok' as const, previews: [] })),
      decidePreview: vi.fn(async () => ({ kind: 'network' as const })),
      clearPreviews: vi.fn(async () => ({
        kind: 'ok' as const,
        clearedIds: [],
        notFoundIds: [],
      })),
    };

    const hook = mountHook({
      daemon,
      sendToContent,
      getActiveTabId: () => 10,
      getActiveTabOrigin: () => 'http://localhost:5173',
      getEditItems: () => [],
    });

    act(() => {
      hook.current().handleResync([makeSession({ tabId: 99 })]);
    });
    expect(sendToContent).not.toHaveBeenCalledWith(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
      expect.anything(),
      expect.anything(),
    );

    act(() => {
      hook.current().handleResync([makeSession({ tabId: 10 })]);
    });
    expect(sendToContent).toHaveBeenCalledWith(
      FEATURE_MESSAGE_TYPES.AGENT_PREVIEW_SET,
      expect.objectContaining({ tabId: 10, previewId: 'prev-1', variantId: 'v1' }),
      10,
    );
  });

  it('sets reviseNotice on revise success and auto-clears when a new preview arrives (FR-05/AC-05)', async () => {
    const sendToContent = vi.fn();
    const initial = makeSession({ previewId: 'prev-1', title: '버튼 색상' });
    const nextPreview = makeSession({ previewId: 'prev-2', title: '버튼 색상 2차' });
    const daemon: PreviewDaemonClient = {
      getPreviews: vi.fn(async () => ({ kind: 'ok' as const, previews: [nextPreview] })),
      decidePreview: vi.fn(async () => ({
        kind: 'ok' as const,
        preview: { ...initial, status: 'rejected' as const, feedback: '조금 더 진하게' },
      })),
      clearPreviews: vi.fn(async () => ({
        kind: 'ok' as const,
        clearedIds: [],
        notFoundIds: [],
      })),
    };

    const hook = mountHook({
      daemon,
      sendToContent,
      getActiveTabId: () => 10,
      getActiveTabOrigin: () => 'http://localhost:5173',
      getEditItems: () => [],
    });

    act(() => {
      hook.current().handleResync([initial]);
    });
    expect(hook.current().sessions).toHaveLength(1);

    await act(async () => {
      await hook.current().revise('prev-1', '조금 더 진하게');
    });
    expect(hook.current().sessions).toHaveLength(0);
    expect(hook.current().reviseNotice).toEqual({
      previewId: 'prev-1',
      title: '버튼 색상',
      feedback: '조금 더 진하게',
    });

    // 새 프리뷰 생성 WS 이벤트 수신 시 reviseNotice 가 자동 해제된다.
    await act(async () => {
      hook.current().handleWsEvent({
        type: 'preview:created',
        payload: { previewId: 'prev-2', tabId: 10 },
      });
    });
    expect(hook.current().reviseNotice).toBeNull();
    expect(hook.current().sessions.map((s) => s.previewId)).toEqual(['prev-2']);
  });

  const GONE = '시안이 사라졌으면 에이전트에게 미리보기를 다시 요청하세요.';
  const CONNECTED = "패널 위쪽 연결 상태가 '연결됨'인지 확인한 뒤";
  const setupFailing = (kind: 'network' | 'pairing-required' | 'invalid') => {
    const hook = mountHook({
      daemon: {
        getPreviews: vi.fn(async () => ({ kind: 'network' as const })),
        decidePreview: vi.fn(async () =>
          kind === 'invalid' ? { kind, issues: ['feedback: Too big'] } : { kind },
        ),
        clearPreviews: vi.fn(async () => ({
          kind: kind === 'invalid' ? ('network' as const) : kind,
        })),
      },
      sendToContent: vi.fn(),
      getActiveTabId: () => 10,
      getEditItems: () => [],
    });
    act(() => {
      hook.current().handleResync([makeSession()]);
    });
    return hook;
  };
  type Run = (controller: AgentPreviewsController) => Promise<void>;
  const ACTIONS: readonly (readonly [string, Run, string])[] = [
    [
      'select',
      (c) => c.selectVariant('prev-1', 'v1'),
      `바꾼 시안을 저장하지 못했습니다. ${CONNECTED} 시안을 다시 누르세요. ${GONE}`,
    ],
    [
      'approve',
      (c) => c.approve('prev-1', 'v1'),
      `시안을 확정하지 못했습니다. ${CONNECTED} '마음에 듦 → 소스 반영'을 다시 누르세요. ${GONE}`,
    ],
    [
      'reject',
      (c) => c.reject('prev-1'),
      `시안을 되돌리지 못했습니다. ${CONNECTED} '되돌리기'를 다시 누르세요.`,
    ],
    [
      'revise',
      (c) => c.revise('prev-1', '더 진하게'),
      `수정 피드백을 보내지 못했습니다. ${CONNECTED} '조금만 더 수정'을 눌러 내용을 다시 입력하세요. ${GONE}`,
    ],
    [
      'clear',
      (c) => c.clearPreview('prev-1'),
      `미리보기를 닫지 못했습니다. ${CONNECTED} '미리보기 닫기'를 다시 누르세요.`,
    ],
  ];

  it.each(ACTIONS)(
    'tells how to recover when %s fails (INT-20261224-130820)',
    async (_n, run, text) => {
      const network = setupFailing('network');
      await act(async () => run(network.current()));
      expect(network.current().error).toBe(text);
      expect(network.current().sessions).toHaveLength(1);

      const unauthorized = setupFailing('pairing-required');
      await act(async () => run(unauthorized.current()));
      expect(unauthorized.current().error).toBe(
        '로컬 서버(데몬) 인증에 실패했습니다. 페이지를 새로고침하세요. 그래도 같으면 CSSPicker를 다시 실행하세요. 새로고침하면 보내지 않은 초안은 사라집니다.',
      );
    },
  );

  it('asks to shorten the feedback when the daemon rejects it (INT-20261224-130820)', async () => {
    const hook = setupFailing('invalid');
    await act(async () => hook.current().revise('prev-1', 'a'.repeat(1_001)));
    expect(hook.current().error).toBe(
      "수정 피드백을 보내지 못했습니다. 1,000자 이하로 줄여 '조금만 더 수정'에 다시 입력하세요.",
    );
  });
});
