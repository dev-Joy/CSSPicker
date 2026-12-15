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
});
