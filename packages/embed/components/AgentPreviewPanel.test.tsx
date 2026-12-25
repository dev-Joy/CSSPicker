import { act } from 'react';
import type { PreviewSession } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { AgentPreviewPanel } from './AgentPreviewPanel';

const baseSession = (overrides: Partial<PreviewSession> = {}): PreviewSession => ({
  previewId: 'prev-1',
  title: '카드 그림자 3종 시안',
  variants: [
    {
      variantId: 'v1',
      label: '안 1 · 은은하게',
      description: '부드러운 확산 그림자',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 2px 8px rgba(0, 0, 0, 0.08)' }],
        },
      ],
    },
    {
      variantId: 'v2',
      label: '안 2 · 또렷하게',
      description: '명확한 깊이감 그림자',
      patches: [
        {
          target: { kind: 'selector', cssSelector: '.card' },
          declarations: [{ property: 'box-shadow', value: '0 6px 18px rgba(0, 0, 0, 0.16)' }],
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

afterEach(() => {
  cleanupDom();
});

describe('AgentPreviewPanel', () => {
  it('renders nothing when there are no preview sessions', () => {
    const { container } = render(
      <AgentPreviewPanel
        sessions={[]}
        resultsByPreviewId={{}}
        busyId={null}
        error={null}
        onSelectVariant={() => undefined}
        onApprove={() => undefined}
        onReject={() => undefined}
        onRevise={() => undefined}
        onClear={() => undefined}
      />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('switches variants, approves, rejects, and submits revision feedback', () => {
    const onSelectVariant = vi.fn();
    const onApprove = vi.fn();
    const onReject = vi.fn();
    const onRevise = vi.fn();
    const onClear = vi.fn();

    const { container } = render(
      <AgentPreviewPanel
        sessions={[baseSession()]}
        resultsByPreviewId={{}}
        busyId={null}
        error={null}
        onSelectVariant={onSelectVariant}
        onApprove={onApprove}
        onReject={onReject}
        onRevise={onRevise}
        onClear={onClear}
      />,
    );

    expect(container.textContent).toContain('카드 그림자 3종 시안');
    expect(container.textContent).toContain('미리보기 중');
    expect(container.textContent).toContain('부드러운 확산 그림자');

    const buttons = Array.from(container.querySelectorAll('button'));
    const variant2Btn = buttons.find((btn) => btn.textContent === '안 2 · 또렷하게');
    expect(variant2Btn).toBeDefined();
    act(() => {
      variant2Btn?.click();
    });
    expect(onSelectVariant).toHaveBeenCalledWith('prev-1', 'v2');

    const approveBtn = buttons.find((btn) => btn.textContent === '마음에 듦 → 소스 반영');
    act(() => {
      approveBtn?.click();
    });
    expect(onApprove).toHaveBeenCalledWith('prev-1', 'v1');

    const rejectBtn = buttons.find((btn) => btn.textContent === '되돌리기');
    act(() => {
      rejectBtn?.click();
    });
    expect(onReject).toHaveBeenCalledWith('prev-1');

    const reviseBtn = buttons.find((btn) => btn.textContent === '조금만 더 수정');
    act(() => {
      reviseBtn?.click();
    });

    const textarea = container.querySelector('textarea') as HTMLTextAreaElement;
    expect(textarea).not.toBeNull();
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, '그림자를 더 연하게');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const submitBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === '피드백 전송',
    );
    act(() => {
      submitBtn?.click();
    });
    expect(onRevise).toHaveBeenCalledWith('prev-1', '그림자를 더 연하게');
  });

  it('displays unmatched and truncated warning banners and approved state banner', () => {
    const onClear = vi.fn();
    const { container } = render(
      <AgentPreviewPanel
        sessions={[baseSession({ status: 'approved', approvedVariantId: 'v2' })]}
        resultsByPreviewId={{
          'prev-1': {
            previewId: 'prev-1',
            variantId: 'v2',
            matchedCount: 50,
            unmatchedTargets: ['.ghost'],
            truncatedCount: 4,
          },
        }}
        busyId={null}
        error={null}
        onSelectVariant={() => undefined}
        onApprove={() => undefined}
        onReject={() => undefined}
        onRevise={() => undefined}
        onClear={onClear}
      />,
    );

    expect(container.textContent).toContain('확정됨');
    expect(container.querySelector('[data-preview-unmatched]')?.textContent).toContain('.ghost');
    expect(container.querySelector('[data-preview-truncated]')?.textContent).toContain('4개');
    expect(container.querySelector('[data-preview-approved]')?.textContent).toContain(
      "확정되었습니다. 에이전트에게 '확정한 시안 반영해줘'라고 요청하세요.",
    );

    const closeBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === '미리보기 닫기',
    );
    act(() => {
      closeBtn?.click();
    });
    expect(onClear).toHaveBeenCalledWith('prev-1');
  });

  it('displays reviseNotice banner even when sessions are empty and supports dismiss (FR-05/AC-05)', () => {
    const onDismiss = vi.fn();
    const { container } = render(
      <AgentPreviewPanel
        sessions={[]}
        resultsByPreviewId={{}}
        busyId={null}
        error={null}
        reviseNotice={{
          previewId: 'prev-1',
          title: '카드 그림자 3종 시안',
          feedback: '그림자를 더 연하게',
        }}
        onDismissReviseNotice={onDismiss}
        onSelectVariant={() => undefined}
        onApprove={() => undefined}
        onReject={() => undefined}
        onRevise={() => undefined}
        onClear={() => undefined}
      />,
    );

    const banner = container.querySelector('[data-preview-revised]');
    expect(banner?.textContent).toContain(
      '수정 피드백이 기록되었습니다. 에이전트에게 추가 조정을 요청하세요.',
    );
    expect(banner?.textContent).toContain('카드 그림자 3종 시안: 그림자를 더 연하게');

    const dismissBtn = Array.from(container.querySelectorAll('button')).find(
      (btn) => btn.textContent === '닫기',
    );
    // INT-20261224-130822 U-5 — 긴 안내 문장 옆에서도 눌리지 않는다.
    expect(dismissBtn?.classList).toContain('shrink-0');
    act(() => {
      dismissBtn?.click();
    });
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['미리보기 중', {}],
    ['확정됨', { status: 'approved', approvedVariantId: 'v1' }],
  ] as const)('keeps the "%s" badge on one line next to a long title', (label, overrides) => {
    const { container } = render(
      <AgentPreviewPanel
        sessions={[baseSession({ title: '아주 긴 미리보기 제목 '.repeat(8).trim(), ...overrides })]}
        resultsByPreviewId={{}}
        busyId={null}
        error={null}
        onSelectVariant={() => undefined}
        onApprove={() => undefined}
        onReject={() => undefined}
        onRevise={() => undefined}
        onClear={() => undefined}
      />,
    );

    // INT-20261225-003530 — 제목만 말줄임되고 배지는 줄어들거나 접히지 않는다.
    const title = container.querySelector('h2');
    expect(title?.classList).toContain('min-w-0');
    expect(title?.classList).toContain('truncate');
    const badge = title?.nextElementSibling;
    expect(badge?.textContent).toBe(label);
    expect(badge?.classList).toContain('shrink-0');
    expect(badge?.classList).toContain('whitespace-nowrap');
  });
});
