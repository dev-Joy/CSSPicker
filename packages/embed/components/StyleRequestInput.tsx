import { Fragment, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import type { LlmProviderId } from '@csspicker/shared';
import { AUTH_FAILED_MESSAGE } from '../lib/error-messages';
import type { LayoutAnswers } from '../lib/layout/layout-intent';
import type {
  StyleRequestFailure,
  StyleRequestLlmFailureReason,
  StyleRequestLlmState,
  StyleRequestPreviewState,
} from '../lib/style-request/parse-style-request';
import {
  STYLE_REQUEST_FAILURE_GUIDES,
  STYLE_REQUEST_PLACEHOLDER,
} from '../lib/style-request/style-request-guides';
import {
  styleChoiceKey,
  type StyleChoicePick,
  type StyleRequestChoice,
} from '../lib/style-request/style-choice';
import { replaceTextareaText } from '../lib/style-request/replace-textarea-text';
import { acceptSuggestion, suggestionsFor } from '../lib/style-request/suggestions';
import { UI_TERMS } from '../lib/ui-terms';
import { StyleLevelChoices, StyleRequestChoices } from './StyleRequestChoices';
import { Button, Textarea } from './ui';

// INT-20261206-005538 FR — 자연어 스타일 변경 요청(styleRequest). 예: "배경색을 토마토색으로".
// 메모(note)와 달리 단독 전송이 가능하며, 에이전트는 선택 요소의 스타일 변경으로만 해석한다(D-04·D-06).
// INT-20261218-123839 — 선택적 미리보기 콜백·상태 props 를 하위 호환으로 추가한다(미지정 시 기존 동작).
// INT-20261224-123630 FR-11·FR-18 — 입력 멈춤 자동 실행 예약(IME 조합 중 포함), AI 미리보기 상태 문구.

export type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';

export type StyleRequestInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onPreviewApply?: (value: string) => void;
  /** 입력이 바뀔 때마다 호출한다(자동 실행 예약). IME 조합 중에도 호출한다. */
  readonly onPreviewSchedule?: (value: string) => void;
  /** AI 미리보기를 요청한다. 없으면 버튼을 그리지 않는다. */
  readonly onPreviewAi?: (value: string) => void;
  readonly onPreviewCancel?: () => void;
  readonly onPreviewConfirm?: () => void;
  readonly onPreviewChoose?: (answer: LayoutAnswers) => void;
  readonly onPreviewPick?: (choice: StyleRequestChoice, answer: StyleChoicePick) => void;
  /** 입력란의 문장을 코드로 바꾸는 함수를 받는다. */
  readonly replaceTextRef?: Ref<(text: string) => void>;
  readonly previewState?: StyleRequestPreviewState;
};

const SUGGESTIONS_ID = 'edit-style-request-suggestions';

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
};

const llmTextOf = (llm: StyleRequestLlmState): string => {
  if (llm.phase === 'available') {
    return `바로 미리보기하지 못한 표현이 있어요. AI로 미리보기를 누르면 요청 문장과 요소 정보를 ${llm.provider ? PROVIDER_LABELS[llm.provider] : 'AI 회사'}에 보내요(요금이 생길 수 있어요)`;
  }
  if (llm.phase === 'generating') {
    const provider = llm.provider ? `${PROVIDER_LABELS[llm.provider]} AI` : 'AI';
    return `${provider}로 미리보기를 만드는 중입니다…`;
  }
  if (llm.phase === 'not-configured') {
    return `AI 미리보기를 쓰려면 CSSPicker 폴더에서 \`${UI_TERMS.daemonCommand} llm set\`을 실행해 API 키를 등록하세요. 등록한 뒤 미리보기 적용을 누르면 AI 버튼이 나타나요`;
  }
  if (llm.phase === 'failed') {
    return llm.reason === undefined ? UPSTREAM_TEXT : LLM_FAILURE_LABELS[llm.reason];
  }
  const { counts } = llm;
  if (counts === undefined) {
    return '';
  }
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
  return `AI 미리보기 적용됨: ${applied}${excluded === '' ? '' : ` (제외: ${excluded})`}`;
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
    case 'deferred':
      return `미리보기 없이 전달할 요청 ${previewState.pendingRequests ?? 0}건: 확정하면 저장합니다`;
    default:
      return '';
  }
};

/** 확정이 저장하지 않고 새 문장을 보여 주기만 했을 때 다음에 할 일. */
const unsavedTextOf = (previewState: StyleRequestPreviewState, canConfirm: boolean): string => {
  const hasOpenChoice =
    (previewState.layout?.choices.length ?? 0) > 0 ||
    (previewState.choices ?? []).some(({ pick }) => Object.keys(pick).length === 0);
  if (!canConfirm) {
    return `새 문장은 아직 저장하지 않았어요${hasOpenChoice ? '. 아래에서 골라 주세요' : ''}`;
  }
  const done =
    previewState.status === 'deferred' ? '아직 저장하지 않았어요' : '새 문장을 미리봤어요';
  return `${done}. ${hasOpenChoice ? '남은 것을 고르거나 ' : ''}확정을 한 번 더 눌러 주세요`;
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
  onPreviewPick,
  replaceTextRef,
  previewState,
}: StyleRequestInputProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pick = (choice: StyleRequestChoice, answer: StyleChoicePick): void => {
    onPreviewPick?.(choice, answer);
    // 문장을 바꾼 버튼은 사라지므로 이어 쓸 입력란으로 옮긴다.
    if (
      choice.kind === 'options' &&
      ['replace-text', 'adjust'].includes(
        choice.options[Number(answer.option)]?.effect.type ?? 'replace-text',
      )
    ) {
      textareaRef.current?.focus();
    }
  };
  const hasPreviewUi =
    onPreviewApply !== undefined ||
    onPreviewCancel !== undefined ||
    onPreviewConfirm !== undefined ||
    previewState !== undefined;
  const failures = previewState?.failures ?? [];
  const llm = previewState?.llm;
  const layout = previewState?.layout;
  const relatedCount = (llm?.counts?.parent ?? 0) + (llm?.counts?.children ?? 0);
  const cancelDisabled = previewState?.active !== true && llm?.phase !== 'generating';
  const confirmDisabled =
    previewState?.active !== true ||
    (previewState.appliedCount <= 0 &&
      relatedCount <= 0 &&
      (previewState.pendingRequests ?? 0) <= 0);
  // 선택 요소에 적용된 것이 없으면 AI 문구만 보여 준다("0개 속성"·"실패"와 겹치지 않게).
  const showStatusText =
    previewState !== undefined &&
    (previewState.appliedCount > 0 || (llm?.phase !== 'generating' && llm?.phase !== 'applied')) &&
    // 고를 것이나 안내가 있으면 실패가 아니다.
    (previewState.status !== 'failed' ||
      !(layout?.choices.length || layout?.notes.length || previewState.choices));
  const guideOf = ({ hint, reason }: StyleRequestFailure): string =>
    hint ?? STYLE_REQUEST_FAILURE_GUIDES[reason];
  const targetText = !previewState?.active
    ? undefined
    : previewState.parentChildCount !== undefined
      ? `부모가 바뀝니다 · 함께 있는 요소 ${previewState.parentChildCount}개. 이 부모가 다른 곳에서도 쓰이면 함께 바뀝니다`
      : layout?.target === 'self' && layout.declarations.length > 0
        ? `이 요소 안쪽이 바뀝니다 · 안쪽 요소 ${layout.affectedCount}개`
        : undefined;

  // INT-20261225-011041 — 자동완성. 문장 끝에서 친 값과 지금 값이 같을 때만 추천을 보인다.
  const isComposingRef = useRef(false);
  const isAcceptingRef = useRef(false);
  const [typedValue, setTypedValue] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestions =
    onPreviewApply !== undefined && typedValue === value ? suggestionsFor(value) : [];
  const isOpen = suggestions.length > 0;
  const activeSuggestion = suggestions[activeIndex];
  const closeSuggestions = (): void => setTypedValue(null);
  // 조합 중에는 입력기에 따라 커서가 조합 중인 글자 앞으로 보고될 수 있어 한 글자를 봐준다.
  const isCaretAtEnd = ({ selectionStart, value: text }: HTMLTextAreaElement): boolean =>
    selectionStart >= text.length - (isComposingRef.current ? 1 : 0);
  const closeIfCaretMoved = (event: { readonly currentTarget: HTMLTextAreaElement }): void => {
    if (!isCaretAtEnd(event.currentTarget)) {
      closeSuggestions();
    }
  };
  // 패널의 다른 버튼을 누르면 닫는다. 누르는 순간이 아니라 click 에 닫아 버튼이 밀려 빗나가지 않게 한다.
  useEffect(() => {
    const root = textareaRef.current?.getRootNode();
    if (!isOpen || root === undefined) {
      return undefined;
    }
    const closeOnClick = (event: Event): void => {
      if (event.target !== textareaRef.current) {
        setTypedValue(null);
      }
    };
    root.addEventListener('click', closeOnClick);
    return () => root.removeEventListener('click', closeOnClick);
  }, [isOpen]);
  // 넣는 동안 오는 input 이벤트는 값만 반영한다. 예약까지 하면 두 번 적용된다.
  const replaceText = (textarea: HTMLTextAreaElement, next: string): boolean => {
    isAcceptingRef.current = true;
    const isReplaced = replaceTextareaText(textarea, next);
    isAcceptingRef.current = false;
    return isReplaced;
  };
  useImperativeHandle(replaceTextRef, () => (next) => {
    const textarea = textareaRef.current;
    const { activeElement } = (textarea?.getRootNode() ?? document) as Document | ShadowRoot;
    // 패널 밖에 있는 포커스는 가져오지 않는다. 이때는 부른 쪽이 저장한 값이 그대로 보인다.
    if (textarea === null || activeElement === null || activeElement === document.body) {
      return;
    }
    replaceText(textarea, next);
    if (activeElement !== textarea) {
      (activeElement as HTMLElement).focus({ preventScroll: true });
    }
  });
  const accept = (suggestion: string): void => {
    const textarea = textareaRef.current;
    if (textarea === null) {
      return;
    }
    const next = acceptSuggestion(textarea.value, suggestion);
    closeSuggestions();
    if (!replaceText(textarea, next)) {
      onChange(next);
    }
    onPreviewApply?.(next);
  };
  /** 추천 목록이 처리한 키면 true. 조합 중인 키는 부르기 전에 거른다. */
  const handleSuggestionKey = (key: string): boolean => {
    if (key === 'ArrowDown') {
      setActiveIndex(Math.min(activeIndex + 1, suggestions.length - 1));
    } else if (key === 'ArrowUp' && activeIndex >= 0) {
      setActiveIndex(activeIndex - 1);
    } else if (key === 'Enter' && activeSuggestion !== undefined) {
      accept(activeSuggestion);
    } else if (key === 'Escape') {
      closeSuggestions();
    } else {
      return false;
    }
    return true;
  };

  return (
    <div className="space-y-1.5">
      <label
        className="block text-[13px] font-semibold text-slate-700"
        htmlFor="edit-style-request"
      >
        스타일 변경 요청(자연어)
      </label>
      <Textarea
        ref={textareaRef}
        id="edit-style-request"
        aria-label="스타일 변경 요청"
        value={value}
        rows={2}
        maxLength={STYLE_REQUEST_MAX_LENGTH}
        onChange={(event) => {
          onChange(event.target.value);
          if (isAcceptingRef.current) {
            return;
          }
          setTypedValue(isCaretAtEnd(event.target) ? event.target.value : null);
          setActiveIndex(-1);
          onPreviewSchedule?.(event.target.value);
        }}
        onCompositionStart={() => {
          isComposingRef.current = true;
        }}
        onCompositionEnd={() => {
          isComposingRef.current = false;
        }}
        // React onSelect 는 document.activeElement 를 보므로 Shadow DOM 안에서는 오지 않는다.
        onKeyUp={closeIfCaretMoved}
        onClick={closeIfCaretMoved}
        onKeyDown={(event) => {
          if (
            onPreviewApply === undefined ||
            event.shiftKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.nativeEvent.isComposing === true ||
            event.keyCode === 229
          ) {
            return;
          }
          if (isOpen && handleSuggestionKey(event.key)) {
            // Escape 를 막아야 패널이 함께 닫히지 않는다.
            event.preventDefault();
            return;
          }
          if (event.key !== 'Enter') {
            return;
          }
          event.preventDefault();
          closeSuggestions();
          onPreviewApply(value);
        }}
        placeholder={STYLE_REQUEST_PLACEHOLDER}
        aria-describedby="edit-style-request-hint"
        aria-autocomplete={onPreviewApply === undefined ? undefined : 'list'}
        aria-controls={isOpen ? SUGGESTIONS_ID : undefined}
        aria-activedescendant={
          activeSuggestion === undefined ? undefined : `${SUGGESTIONS_ID}-${activeIndex}`
        }
      />
      {isOpen ? (
        <div
          id={SUGGESTIONS_ID}
          role="listbox"
          aria-label="스타일 요청 추천"
          className="overflow-hidden rounded-md border border-slate-200 bg-white"
        >
          {suggestions.map((suggestion, index) => (
            <div
              key={suggestion}
              id={`${SUGGESTIONS_ID}-${index}`}
              role="option"
              aria-selected={index === activeIndex}
              className="flex min-h-7 cursor-pointer items-center px-2.5 text-xs text-slate-700 [overflow-wrap:anywhere] hover:bg-slate-100 aria-selected:bg-slate-200"
              onClick={() => accept(suggestion)}
            >
              {suggestion}
            </div>
          ))}
        </div>
      ) : null}
      {onPreviewApply === undefined ? null : (
        <p role="status" className="sr-only">
          {isOpen ? `추천 ${suggestions.length}개. 위아래 화살표로 고르고 Enter로 넣으세요` : ''}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between">
        <p id="edit-style-request-hint" className="text-xs text-slate-500">
          여러 개는 쉼표(,)로 나눠 적어주세요
        </p>
        <span className="text-xs text-slate-500" data-style-request-count="true">
          {value.length}/{STYLE_REQUEST_MAX_LENGTH}
        </span>
      </div>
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
              onClick={onPreviewConfirm}
            >
              확정
            </Button>
          )}
          {onPreviewAi === undefined ||
          llm === undefined ||
          llm.phase === 'not-configured' ? null : (
            <Button
              size="xs"
              // disabled 는 포커스를 잃게 한다. 중복 클릭은 훅이 거른다.
              aria-disabled={llm.phase === 'generating' || llm.phase === 'applied'}
              className="aria-disabled:opacity-40"
              data-style-request-preview-action="ai"
              onClick={() => onPreviewAi(value)}
            >
              AI로 미리보기
            </Button>
          )}
        </div>
      ) : null}
      {hasPreviewUi ? (
        <div aria-live="polite" data-style-request-preview-status="true" className="space-y-1">
          {previewState?.isUnsaved === true ? (
            <p className="text-xs font-semibold text-slate-700" data-preview-unsaved="true">
              {unsavedTextOf(previewState, !confirmDisabled)}
            </p>
          ) : null}
          {previewState === undefined ||
          !showStatusText ||
          previewState.status === 'idle' ? null : (
            <p className="text-xs text-slate-600">{statusTextOf(previewState)}</p>
          )}
          {llm === undefined ? null : (
            <p
              className="text-xs text-slate-600"
              data-style-preview-llm={llm.phase}
              data-llm-reason={llm.reason}
            >
              {llmTextOf(llm)}
            </p>
          )}
          {[
            previewState?.followUp,
            targetText,
            ...(layout?.notes ?? []),
            ...(previewState?.notes ?? []),
          ].map((text) =>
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
          {onPreviewPick === undefined
            ? null
            : previewState?.choices?.map((open) => (
                <StyleLevelChoices
                  key={styleChoiceKey(open.choice)}
                  {...open}
                  onPick={(answer) => pick(open.choice, answer)}
                />
              ))}
        </div>
      ) : null}
    </div>
  );
}
