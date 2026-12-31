import { Fragment, useRef } from 'react';
import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import type { LlmProviderId } from '@csspicker/shared';
import { AUTH_FAILED_MESSAGE } from '../lib/error-messages';
import type { LayoutAnswers } from '../lib/layout/layout-intent';
import type { ChromeAiOnboardingState } from '../lib/style-request/chrome-ai';
import type {
  StyleRequestFailure,
  StyleRequestFailureReason,
  StyleRequestLlmFailureReason,
  StyleRequestLlmState,
  StyleRequestPreviewState,
} from '../lib/style-request/parse-style-request';
import type { TextRequestPreviewState } from '../lib/text-request/use-text-request';
import { UI_TERMS } from '../lib/ui-terms';
import { ChromeAiStatusChip } from './ChromeAiStatusChip';
import { StyleRequestChoices } from './StyleRequestChoices';
import { Button, Textarea } from './ui';

// INT-20261229-215442 — 자연어/CSS 직입력 스타일 요청 UI + Chrome 내장 AI 상태 칩 + 외부 LLM 폴백 안내.

export type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';

export type StyleRequestInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onPreviewApply?: (value: string) => void;
  /** 입력이 바뀔 때마다 호출한다(자동 실행 예약). IME 조합 중에도 호출한다. */
  readonly onPreviewSchedule?: (value: string) => void;
  /** 데몬 외부 LLM 미리보기를 요청한다. 없으면 버튼을 그리지 않는다. */
  readonly onPreviewAi?: (value: string) => void;
  readonly onPreviewCancel?: () => void;
  readonly onPreviewConfirm?: () => void;
  readonly onPreviewChoose?: (answer: LayoutAnswers) => void;
  readonly previewState?: StyleRequestPreviewState;
  readonly textPreviewState?: TextRequestPreviewState;
  readonly chromeAi?: ChromeAiOnboardingState;
};

const STYLE_REQUEST_PLACEHOLDER =
  '예: 배경색을 토마토색으로, 모서리 둥글게 (또는 color: #ff6347; padding: 12px)';

const STYLE_REQUEST_FAILURE_GUIDES: Readonly<Record<StyleRequestFailureReason, string>> = {
  'unsupported-property': '미리보기에서 지원하지 않는 CSS 속성입니다',
  'unresolved-value': '로컬 직입력으로 적용할 수 없는 표현입니다',
  'invalid-value': '유효하지 않은 CSS 값입니다',
  'safety-rejected': '보안상 미리보기에서 차단된 구문입니다',
};

const PROVIDER_LABELS: Readonly<Record<LlmProviderId, string>> = {
  anthropic: 'Anthropic',
  google: 'Google',
  openai: 'OpenAI',
};

const TIMEOUT_TEXT = 'AI 응답이 늦어 중단했습니다. 다시 시도하세요';
const UPSTREAM_TEXT =
  'AI 서비스 오류로 미리보기를 만들지 못했습니다. 잠시 후 다시 시도하고, 계속되면 API 키를 확인하세요';

const LLM_FAILURE_LABELS: Readonly<Record<StyleRequestLlmFailureReason, string>> = {
  'llm-not-configured': UPSTREAM_TEXT,
  'upstream-auth-failed': `AI 서비스가 API 키를 거부했습니다. CSSPicker 폴더에서 \`${UI_TERMS.daemonCommand} llm set\`을 실행해 키를 다시 등록하세요`,
  'upstream-rate-limited': 'AI 서비스 사용 한도를 넘었습니다. 잠시 후 다시 시도하세요',
  'upstream-timeout': TIMEOUT_TEXT,
  'upstream-error': UPSTREAM_TEXT,
  'invalid-model-output': 'AI 응답을 해석하지 못했습니다. 다시 시도하거나 문장을 바꿔 보세요',
  'model-refused': 'AI가 이 요청을 거절했습니다. 문장을 바꿔 다시 시도하세요',
  'no-applicable-declarations':
    'AI가 적용할 스타일을 찾지 못했습니다. 원하는 모양을 더 구체적으로 적어 보세요',
  'invalid-request': 'AI 미리보기 요청을 보내지 못했습니다. 문장을 줄이거나 요소를 다시 선택하세요',
  'rate-limited': 'AI 미리보기 요청이 너무 많습니다. 잠시 후 다시 시도하세요',
  timeout: TIMEOUT_TEXT,
  'pairing-required': AUTH_FAILED_MESSAGE,
  network:
    '데몬에 연결할 수 없어 AI 미리보기를 만들지 못했습니다. 연결 상태를 확인한 뒤 다시 시도하세요',
  unavailable: 'Chrome 내장 AI를 현재 사용할 수 없습니다',
  error: 'Chrome 내장 AI로 미리보기를 만들지 못했습니다. 다시 시도하거나 문장을 바꿔 보세요',
};

const formatAppliedSummary = (
  prefix: string,
  counts: NonNullable<StyleRequestLlmState['counts']>,
): string => {
  const applied = [
    ...(counts.self > 0 ? [`선택 요소 ${counts.self}개 속성`] : []),
    ...(counts.parent > 0 ? [`부모 ${counts.parent}개 속성`] : []),
    ...(counts.children > 0 ? [`자식 ${counts.children}개 요소`] : []),
  ].join(', ');
  const excluded = [
    ...(counts.parentRejected ? ['부모 요소'] : []),
    ...(counts.truncatedChildren > 0 ? [`자식 ${counts.truncatedChildren}개`] : []),
    ...(counts.droppedCount > 0 ? [`허용되지 않는 값 ${counts.droppedCount}개`] : []),
  ].join(', ');
  return `${prefix}: ${applied}${excluded === '' ? '' : ` (제외: ${excluded})`}`;
};

const llmTextOf = (llm: StyleRequestLlmState): string => {
  if (llm.source === 'chrome-ai') {
    if (llm.phase === 'generating') {
      return 'Chrome 내장 AI로 미리보기를 만드는 중입니다…';
    }
    if (llm.phase === 'failed') {
      return llm.reason === undefined
        ? LLM_FAILURE_LABELS.error
        : LLM_FAILURE_LABELS[llm.reason];
    }
    if (llm.phase === 'applied' && llm.counts !== undefined) {
      return formatAppliedSummary('Chrome AI 미리보기 적용됨', llm.counts);
    }
    return '';
  }

  if (llm.phase === 'available') {
    const providerLabel = llm.provider ? PROVIDER_LABELS[llm.provider] : 'AI 회사';
    const prefix =
      llm.reason === undefined
        ? '바로 미리보기하지 못한 표현이 있어요.'
        : 'Chrome 내장 AI로 미리보기를 만들지 못했어요.';
    return `${prefix} AI로 미리보기를 누르면 요청 문장과 요소 정보를 ${providerLabel}에 보내요(요금이 생길 수 있어요)`;
  }
  if (llm.phase === 'generating') {
    const provider = llm.provider ? `${PROVIDER_LABELS[llm.provider]} AI` : 'AI';
    return `${provider}로 미리보기를 만드는 중입니다…`;
  }
  if (llm.phase === 'not-configured') {
    return `AI 미리보기를 쓰려면 아래 Chrome AI를 준비하거나 CSSPicker 폴더에서 \`${UI_TERMS.daemonCommand} llm set\`을 실행해 API 키를 등록하세요`;
  }
  if (llm.phase === 'failed') {
    return llm.reason === undefined ? UPSTREAM_TEXT : LLM_FAILURE_LABELS[llm.reason];
  }
  return llm.counts === undefined ? '' : formatAppliedSummary('AI 미리보기 적용됨', llm.counts);
};

const statusTextOf = (previewState: StyleRequestPreviewState): string => {
  switch (previewState.status) {
    case 'applied':
      return `미리보기 적용됨: ${previewState.appliedCount}개 속성`;
    case 'partial':
      return `미리보기 부분 적용: ${previewState.appliedCount}개 속성 적용, ${previewState.failures.length}개 항목 미적용`;
    case 'failed':
      return '미리보기 실패: 적용 가능한 속성이 없습니다';
    case 'detached':
      return '대상 요소를 찾지 못해 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요';
    case 'ambiguous':
      return '대상 요소가 1개가 아니어서 미리보기를 적용하지 않았습니다. 요소를 다시 선택하세요';
    default:
      return '';
  }
};

const unsavedTextOf = (previewState: StyleRequestPreviewState, canConfirm: boolean): string => {
  const hasOpenChoice = (previewState.layout?.choices.length ?? 0) > 0;
  if (!canConfirm) {
    return `새 문장은 아직 저장하지 않았어요${hasOpenChoice ? '. 아래에서 골라 주세요' : ''}`;
  }
  return `새 문장을 미리봤어요. ${hasOpenChoice ? '남은 것을 고르거나 ' : ''}확정을 한 번 더 눌러 주세요`;
};

export function StyleRequestInput({
  value,
  onChange,
  onPreviewApply,
  onPreviewSchedule,
  onPreviewAi,
  onPreviewCancel,
  onPreviewConfirm,
  onPreviewChoose,
  previewState,
  textPreviewState,
  chromeAi,
}: StyleRequestInputProps) {
  const composingRef = useRef(false);
  const hasPreviewUi =
    onPreviewApply !== undefined ||
    onPreviewCancel !== undefined ||
    onPreviewConfirm !== undefined ||
    previewState !== undefined ||
    textPreviewState !== undefined;
  const llm = previewState?.llm;
  const isLlmGenerating = llm?.phase === 'generating';
  const failures = (previewState?.failures ?? []).filter(
    (failure) => !(isLlmGenerating && failure.reason === 'unresolved-value' && failure.deferredToAgent),
  );
  const layout = previewState?.layout;
  const relatedCount = (llm?.counts?.parent ?? 0) + (llm?.counts?.children ?? 0);
  const hasTextActive = textPreviewState?.active === true;
  const cancelDisabled =
    previewState?.active !== true && llm?.phase !== 'generating' && !hasTextActive;
  const hasStyleConfirmable =
    previewState?.active === true && (previewState.appliedCount > 0 || relatedCount > 0);
  const confirmDisabled = !hasStyleConfirmable && !hasTextActive;
  const showStatusText =
    previewState !== undefined &&
    (previewState.appliedCount > 0 || (llm?.phase !== 'generating' && llm?.phase !== 'applied')) &&
    (previewState.status !== 'failed' || !(layout?.choices.length || layout?.notes.length));
  const guideOf = ({ hint, reason }: StyleRequestFailure): string =>
    hint ?? STYLE_REQUEST_FAILURE_GUIDES[reason];
  const targetText = !previewState?.active
    ? undefined
    : previewState.parentChildCount !== undefined
      ? `부모가 바뀝니다 · 함께 있는 요소 ${previewState.parentChildCount}개. 이 부모가 다른 곳에서도 쓰이면 함께 바뀝니다`
      : layout?.target === 'self' && layout.declarations.length > 0
        ? `이 요소 안쪽이 바뀝니다 · 안쪽 요소 ${layout.affectedCount}개`
        : undefined;

  const showDaemonAiButton =
    onPreviewAi !== undefined &&
    llm !== undefined &&
    llm.source === 'daemon-llm' &&
    llm.phase !== 'not-configured';

  return (
    <div className="space-y-1.5">
      <label
        className="block text-[13px] font-semibold text-slate-700"
        htmlFor="edit-style-request"
      >
        스타일 변경 요청(자연어)
      </label>
      <Textarea
        id="edit-style-request"
        aria-label="스타일 변경 요청"
        value={value}
        rows={2}
        maxLength={STYLE_REQUEST_MAX_LENGTH}
        onChange={(event) => {
          onChange(event.target.value);
          onPreviewSchedule?.(event.target.value);
        }}
        onCompositionStart={() => {
          composingRef.current = true;
        }}
        onCompositionEnd={() => {
          composingRef.current = false;
        }}
        onKeyDown={(event) => {
          if (
            onPreviewApply === undefined ||
            event.shiftKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.nativeEvent.isComposing === true ||
            event.keyCode === 229 ||
            event.key !== 'Enter'
          ) {
            return;
          }
          event.preventDefault();
          onPreviewApply(value);
        }}
        placeholder={STYLE_REQUEST_PLACEHOLDER}
        aria-describedby="edit-style-request-hint"
      />
      <div className="flex flex-wrap items-center justify-between">
        <p id="edit-style-request-hint" className="text-xs text-slate-500">
          자연어, CSS(속성: 값;), 글자 변경(&quot;로그인&quot;을 &quot;시작하기&quot;로 바꿔줘)을
          적어 주세요
        </p>
        <span className="text-xs text-slate-500" data-style-request-count="true">
          {value.length}/{STYLE_REQUEST_MAX_LENGTH}
        </span>
      </div>
      {chromeAi === undefined ? null : <ChromeAiStatusChip chromeAi={chromeAi} />}
      {hasPreviewUi ? (
        <div className="flex flex-wrap items-center gap-1.5">
          {onPreviewApply === undefined ? null : (
            <Button
              type="button"
              variant="secondary"
              size="xs"
              data-style-request-preview-action="apply"
              onClick={() => onPreviewApply(value)}
            >
              미리보기 적용
            </Button>
          )}
          {onPreviewCancel === undefined ? null : (
            <Button
              type="button"
              variant="outline"
              size="xs"
              disabled={cancelDisabled}
              data-style-request-preview-action="cancel"
              onClick={onPreviewCancel}
            >
              미리보기 취소
            </Button>
          )}
          {onPreviewConfirm === undefined ? null : (
            <Button
              type="button"
              variant="primary"
              size="xs"
              disabled={confirmDisabled}
              data-style-request-preview-action="confirm"
              onClick={() => {
                if (composingRef.current) {
                  return;
                }
                onPreviewConfirm();
              }}
            >
              확정
            </Button>
          )}
          {showDaemonAiButton ? (
            <Button
              size="xs"
              aria-disabled={llm.phase === 'generating' || llm.phase === 'applied'}
              className="aria-disabled:opacity-40"
              data-style-request-preview-action="ai"
              onClick={() => onPreviewAi(value)}
            >
              AI로 미리보기
            </Button>
          ) : null}
        </div>
      ) : null}
      {hasPreviewUi ? (
        <div aria-live="polite" data-style-request-preview-status="true" className="space-y-1">
          {previewState?.isUnsaved === true ? (
            <p className="text-xs font-semibold text-slate-700" data-preview-unsaved="true">
              {unsavedTextOf(previewState, !confirmDisabled)}
            </p>
          ) : textPreviewState?.isUnsaved === true ? (
            <p className="text-xs font-semibold text-slate-700" data-preview-unsaved="true">
              {confirmDisabled
                ? '새 문장은 아직 저장하지 않았어요'
                : '새 문장을 미리봤어요. 확정을 한 번 더 눌러 주세요'}
            </p>
          ) : null}
          {textPreviewState === undefined ? null : (
            <>
              {textPreviewState.active && textPreviewState.after !== undefined ? (
                <p className="text-xs text-slate-600" data-text-preview-status="applied">
                  글자 미리보기 적용됨: &quot;{textPreviewState.before}&quot; → &quot;
                  {textPreviewState.after}&quot;
                </p>
              ) : null}
              {textPreviewState.active && textPreviewState.origin !== undefined ? (
                <p
                  className="text-xs text-slate-600"
                  data-text-preview-origin={textPreviewState.origin}
                >
                  {textPreviewState.origin === 'list-data'
                    ? '목록 데이터일 수 있습니다'
                    : '소스 글자인지 번역 파일인지 화면만으로는 알 수 없습니다'}
                </p>
              ) : null}
              {textPreviewState.active && textPreviewState.hasNewline === true ? (
                <p className="text-xs text-slate-600" data-text-preview-newline="true">
                  화면에서는 한 줄로 보일 수 있습니다
                </p>
              ) : null}
              {textPreviewState.notice === undefined ? null : (
                <p className="text-xs text-slate-600" data-text-preview-notice="true">
                  {textPreviewState.notice}
                </p>
              )}
              {!textPreviewState.active && textPreviewState.message !== undefined ? (
                <p
                  className="text-xs text-amber-700"
                  data-text-preview-status={textPreviewState.status}
                >
                  {textPreviewState.message}
                </p>
              ) : null}
            </>
          )}
          {previewState === undefined ||
          !showStatusText ||
          previewState.status === 'idle' ? null : (
            <p className="text-xs text-slate-600">{statusTextOf(previewState)}</p>
          )}
          {llm === undefined ? null : (
            <p
              className="text-xs text-slate-600"
              data-style-preview-llm={llm.phase}
              data-style-preview-source={llm.source}
              data-llm-reason={llm.reason}
            >
              {llmTextOf(llm)}
            </p>
          )}
          {[targetText, ...(layout?.notes ?? []), ...(previewState?.notes ?? [])].map((text) =>
            text === undefined ? null : (
              <p key={text} className="text-xs text-slate-600">
                {text}
              </p>
            ),
          )}
          {(llm?.counts?.children ?? 0) > 0 ? (
            <p className="text-xs text-slate-500" data-style-preview-related="true">
              자식 변경은 확정해도 저장되지 않고, 요청 문장으로 에이전트에 전달됩니다
            </p>
          ) : null}
          {failures.length > 0 ? (
            <ul
              className="space-y-0.5 text-xs text-amber-700 [overflow-wrap:anywhere]"
              data-preview-failures="true"
            >
              {[...new Set(failures.map(guideOf))].map((guide) => (
                <li
                  key={guide}
                  data-failure-group={failures.find((f) => guideOf(f) === guide)?.reason}
                >
                  {failures
                    .filter((failure) => guideOf(failure) === guide)
                    .map((failure, index) => (
                      <Fragment key={`${index}-${failure.input}`}>
                        {index > 0 ? ', ' : ''}
                        <span
                          data-preview-failure="true"
                          data-failure-reason={failure.reason}
                          data-deferred-to-agent={failure.deferredToAgent ? 'true' : 'false'}
                        >
                          {failure.input}
                        </span>
                      </Fragment>
                    ))}{' '}
                  — {guide}
                </li>
              ))}
            </ul>
          ) : null}
          {value.trim() !== '' &&
          failures.some((failure) => failure.reason !== 'safety-rejected') ? (
            <p className="text-xs text-slate-600" data-agent-handoff="true">
              전송하면 적은 문장이 에이전트에게 전달돼요
            </p>
          ) : null}
          {onPreviewChoose === undefined || !layout?.choices.length ? null : (
            <StyleRequestChoices choices={layout.choices} onChoose={onPreviewChoose} />
          )}
        </div>
      ) : null}
    </div>
  );
}
