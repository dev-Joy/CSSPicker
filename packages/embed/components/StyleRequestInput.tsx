import { STYLE_REQUEST_MAX_LENGTH } from '@csspicker/shared';
import type {
  StyleRequestFailureReason,
  StyleRequestPreviewState,
} from '../lib/style-request/parse-style-request';
import { Button, Textarea } from './ui';

// INT-20261206-005538 FR — 자연어 스타일 변경 요청(styleRequest). 예: "배경색을 토마토색으로".
// 메모(note)와 달리 단독 전송이 가능하며, 에이전트는 선택 요소의 스타일 변경으로만 해석한다(D-04·D-06).
// INT-20261218-123839 — 선택적 미리보기 콜백·상태 props 를 하위 호환으로 추가한다(미지정 시 기존 동작).

export type { StyleRequestPreviewState } from '../lib/style-request/parse-style-request';

export type StyleRequestInputProps = {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly onPreviewApply?: (value: string) => void;
  readonly onPreviewCancel?: () => void;
  readonly onPreviewConfirm?: () => void;
  readonly previewState?: StyleRequestPreviewState;
};

const FAILURE_REASON_LABELS: Readonly<Record<StyleRequestFailureReason, string>> = {
  'unsupported-property': '지원하지 않는 속성',
  'unresolved-value': '해석하지 못한 값',
  'relative-or-ambiguous': '상대·모호한 표현',
  'invalid-value': '잘못된 값',
  'safety-rejected': '안전 검증 거부',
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
      return '대상 요소를 찾지 못해 미리보기를 적용하지 않았습니다';
    case 'ambiguous':
      return '대상 요소가 1개가 아니어서 미리보기를 적용하지 않았습니다';
    default:
      return '';
  }
};

export function StyleRequestInput({
  value,
  onChange,
  onPreviewApply,
  onPreviewCancel,
  onPreviewConfirm,
  previewState,
}: StyleRequestInputProps) {
  const hasPreviewUi =
    onPreviewApply !== undefined ||
    onPreviewCancel !== undefined ||
    onPreviewConfirm !== undefined ||
    previewState !== undefined;
  const cancelDisabled = previewState?.active !== true;
  const confirmDisabled = previewState?.active !== true || previewState.appliedCount <= 0;

  return (
    <div className="space-y-1.5">
      <label className="block text-xs font-semibold text-slate-600" htmlFor="edit-style-request">
        스타일 변경 요청(자연어)
      </label>
      <Textarea
        id="edit-style-request"
        aria-label="스타일 변경 요청"
        value={value}
        rows={2}
        maxLength={STYLE_REQUEST_MAX_LENGTH}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (onPreviewApply === undefined || event.key !== 'Enter') {
            return;
          }
          if (
            event.shiftKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey ||
            event.nativeEvent.isComposing === true
          ) {
            return;
          }
          event.preventDefault();
          onPreviewApply(value);
        }}
        placeholder="예: 배경색을 토마토색으로"
      />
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
        </div>
      ) : null}
      {hasPreviewUi ? (
        <div aria-live="polite" data-style-request-preview-status="true" className="space-y-1">
          {previewState === undefined ? null : (
            <p className="text-xs text-slate-600">{statusTextOf(previewState)}</p>
          )}
          {previewState !== undefined && previewState.failures.length > 0 ? (
            <ul className="space-y-0.5 text-xs text-amber-700" data-preview-failures="true">
              {previewState.failures.map((failure, index) => (
                <li
                  key={`${index}-${failure.input}`}
                  data-preview-failure="true"
                  data-failure-reason={failure.reason}
                  data-deferred-to-agent={failure.deferredToAgent ? 'true' : 'false'}
                >
                  {failure.input} — {FAILURE_REASON_LABELS[failure.reason]}
                  {failure.deferredToAgent ? ' (에이전트 전달)' : ''}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className="flex items-center justify-between">
        <p className="text-xs text-slate-500">선택한 요소의 스타일 변경만 요청할 수 있어요</p>
        <span className="text-xs text-slate-500" data-style-request-count="true">
          {value.length}/{STYLE_REQUEST_MAX_LENGTH}
        </span>
      </div>
    </div>
  );
}
