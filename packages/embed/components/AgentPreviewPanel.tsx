import { useState } from 'react';
import type { PreviewSession } from '@csspicker/shared';
import type { ReviseNotice } from '../lib/agent-preview/use-agent-previews';
import type { AgentPreviewResultPayload } from '../lib/messages/types';
import { UI_TERMS } from '../lib/ui-terms';
import { Badge, Banner, Button, Panel, Textarea, ToggleButton } from './ui';

// INT-20261215-143721 — 에이전트 라이브 프리뷰 다중 시안 비교 및 확정·되돌리기·수정 피드백 패널.

export type AgentPreviewPanelProps = {
  readonly sessions: readonly PreviewSession[];
  readonly resultsByPreviewId: Readonly<Record<string, AgentPreviewResultPayload>>;
  readonly busyId: string | null;
  readonly error: string | null;
  readonly reviseNotice?: ReviseNotice | null;
  readonly onDismissReviseNotice?: () => void;
  readonly onSelectVariant: (previewId: string, variantId: string) => void;
  readonly onApprove: (previewId: string, variantId?: string) => void;
  readonly onReject: (previewId: string) => void;
  readonly onRevise: (previewId: string, feedback: string) => void;
  readonly onClear: (previewId: string) => void;
};

export function AgentPreviewPanel({
  sessions,
  resultsByPreviewId,
  busyId,
  error,
  reviseNotice,
  onDismissReviseNotice,
  onSelectVariant,
  onApprove,
  onReject,
  onRevise,
  onClear,
}: AgentPreviewPanelProps) {
  const [reviseOpenId, setReviseOpenId] = useState<string | null>(null);
  const [feedbackById, setFeedbackById] = useState<Readonly<Record<string, string>>>({});

  if (sessions.length === 0 && (reviseNotice === undefined || reviseNotice === null)) {
    return null;
  }

  const toggleRevise = (previewId: string): void => {
    setReviseOpenId((current) => (current === previewId ? null : previewId));
  };

  const handleReviseSubmit = (previewId: string): void => {
    const feedback = (feedbackById[previewId] ?? '').trim();
    if (feedback.length === 0) {
      return;
    }
    onRevise(previewId, feedback);
    setReviseOpenId(null);
    setFeedbackById((prev) => {
      const next = { ...prev };
      delete next[previewId];
      return next;
    });
  };

  return (
    <section aria-label={`에이전트 ${UI_TERMS.preview}`} className="space-y-2.5">
      {error === null ? null : (
        <Banner as="p" tone="danger" density="compact" role="alert">
          {error}
        </Banner>
      )}
      {reviseNotice === undefined || reviseNotice === null ? null : (
        <Banner
          as="div"
          tone="info"
          density="compact"
          role="status"
          data-preview-revised=""
          className="space-y-1.5"
        >
          <div className="flex items-start justify-between gap-2.5">
            <p>수정 피드백이 기록되었습니다. 에이전트에게 추가 조정을 요청하세요.</p>
            {onDismissReviseNotice === undefined ? null : (
              <Button
                variant="ghost"
                size="xs"
                className="shrink-0"
                onClick={onDismissReviseNotice}
              >
                닫기
              </Button>
            )}
          </div>
          <p>
            {reviseNotice.title}: {reviseNotice.feedback}
          </p>
        </Banner>
      )}
      {sessions.map((session) => {
        const isBusy = busyId === session.previewId;
        const isApproved = session.status === 'approved';
        const selectedVariantId = isApproved
          ? (session.approvedVariantId ?? session.activeVariantId)
          : session.activeVariantId;
        const activeVariant = session.variants.find(
          (variant) => variant.variantId === selectedVariantId,
        );
        const applyResult = resultsByPreviewId[session.previewId];
        const isReviseOpen = reviseOpenId === session.previewId;
        const draftFeedback = feedbackById[session.previewId] ?? '';

        return (
          <Panel
            key={session.previewId}
            tone="muted"
            padding="md"
            className="space-y-2.5"
            data-preview-id={session.previewId}
          >
            <div className="flex items-center justify-between gap-2.5">
              <h2 className="min-w-0 truncate text-[15px] font-semibold text-slate-800">
                {session.title}
              </h2>
              <Badge
                tone={isApproved ? 'success' : 'sky'}
                size="sm"
                className="shrink-0 whitespace-nowrap"
              >
                {isApproved ? '확정됨' : '미리보기 중'}
              </Badge>
            </div>

            <div role="group" aria-label="시안 선택" className="flex flex-wrap gap-1.5">
              {session.variants.map((variant) => (
                <ToggleButton
                  key={variant.variantId}
                  size="xs"
                  tone="sky-outline"
                  pressed={variant.variantId === selectedVariantId}
                  disabled={isBusy || isApproved}
                  onClick={() => onSelectVariant(session.previewId, variant.variantId)}
                >
                  {variant.label}
                </ToggleButton>
              ))}
            </div>

            {activeVariant?.description === undefined ||
            activeVariant.description.length === 0 ? null : (
              <p className="text-xs text-slate-600">{activeVariant.description}</p>
            )}

            {applyResult !== undefined && applyResult.unmatchedTargets.length > 0 ? (
              <Banner
                as="p"
                tone="warning"
                density="compact"
                role="status"
                data-preview-unmatched=""
              >
                대상 요소를 찾지 못했습니다. 에이전트에게 {UI_TERMS.preview}를 다시 요청하세요:{' '}
                {applyResult.unmatchedTargets.join(', ')}
              </Banner>
            ) : null}

            {applyResult !== undefined && (applyResult.truncatedCount ?? 0) > 0 ? (
              <Banner
                as="p"
                tone="warning"
                density="compact"
                role="status"
                data-preview-truncated=""
              >
                일치 요소가 많아 {applyResult.truncatedCount}개 요소는 미리보기에서 제외되었습니다.
              </Banner>
            ) : null}

            {isApproved ? (
              <div className="space-y-2">
                <Banner
                  as="p"
                  tone="success"
                  density="compact"
                  role="status"
                  data-preview-approved=""
                >
                  확정되었습니다. 에이전트에게 &apos;확정한 시안 반영해줘&apos;라고 요청하세요.
                </Banner>
                <div className="flex justify-end">
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onClear(session.previewId)}
                  >
                    미리보기 닫기
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    variant="primary"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onApprove(session.previewId, session.activeVariantId)}
                  >
                    마음에 듦 → 소스 반영
                  </Button>
                  <Button
                    variant="outline"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => onReject(session.previewId)}
                  >
                    되돌리기
                  </Button>
                  <Button
                    variant="secondary"
                    size="xs"
                    disabled={isBusy}
                    onClick={() => toggleRevise(session.previewId)}
                  >
                    조금만 더 수정
                  </Button>
                </div>

                {isReviseOpen ? (
                  <div className="space-y-1.5">
                    <Textarea
                      size="sm"
                      rows={2}
                      aria-label="수정 피드백"
                      placeholder="예: 그림자를 조금 더 은은하게 해줘"
                      value={draftFeedback}
                      disabled={isBusy}
                      onChange={(event) => {
                        const nextValue = event.target.value;
                        setFeedbackById((prev) => ({ ...prev, [session.previewId]: nextValue }));
                      }}
                    />
                    <div className="flex justify-end gap-1.5">
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={isBusy}
                        onClick={() => setReviseOpenId(null)}
                      >
                        취소
                      </Button>
                      <Button
                        variant="sky"
                        size="xs"
                        disabled={isBusy || draftFeedback.trim().length === 0}
                        onClick={() => handleReviseSubmit(session.previewId)}
                      >
                        피드백 전송
                      </Button>
                    </div>
                  </div>
                ) : null}
              </div>
            )}
          </Panel>
        );
      })}
    </section>
  );
}
