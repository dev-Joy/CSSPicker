import { useRef, useState } from 'react';
import type { UnparsedRequestReason } from '@csspicker/shared';
import type { UnparsedLogController } from '../lib/style-request/use-unparsed-log';
import { Button } from './ui';

// INT-20261225-011036 §6.4 — 실패한 문장 모으기: 켜기·보기·전체 삭제.

const REASON_LABELS: Readonly<Record<UnparsedRequestReason, string>> = {
  'unsupported-property': '지원하지 않는 표현',
  'unresolved-value': '모르는 표현',
  'relative-or-ambiguous': '모호한 표현',
  'invalid-value': '쓸 수 없는 값',
};

export type UnparsedLogView = Omit<UnparsedLogController, 'schedule' | 'commit'>;

export function UnparsedLogSection({ log }: { readonly log: UnparsedLogView }) {
  const [shown, setShown] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);

  return (
    <div className="space-y-1.5 text-xs text-slate-600" data-unparsed-log="">
      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          aria-describedby="unparsed-log-hint"
          checked={log.enabled}
          onChange={(event) => log.setEnabled(event.target.checked)}
        />
        <span>실패한 문장 모으기(이 컴퓨터에만 저장)</span>
      </label>
      <p id="unparsed-log-hint">
        바로 미리보기하지 못한 말과 이유만 이 컴퓨터에 저장해요. 다른 곳으로 보내지 않아요.
        이름·연락처 같은 개인정보는 적지 마세요
      </p>
      <div className="flex flex-wrap items-center gap-1.5">
        <Button
          size="xs"
          onClick={() => {
            setShown(true);
            log.reload();
          }}
        >
          모은 문장 보기
        </Button>
        {confirming ? (
          <>
            <span>모두 지울까요?</span>
            <Button
              variant="danger"
              size="xs"
              onClick={() => {
                // 이 버튼이 사라지므로 남는 버튼으로 포커스를 옮긴다.
                toggleRef.current?.focus();
                setConfirming(false);
                log.clear();
              }}
            >
              지우기
            </Button>
          </>
        ) : null}
        <Button ref={toggleRef} size="xs" onClick={() => setConfirming(!confirming)}>
          {confirming ? '취소' : '전체 삭제'}
        </Button>
      </div>
      {log.error ? <p role="alert">데몬에 연결할 수 없습니다. 연결 상태를 확인하세요</p> : null}
      {!shown ? null : log.entries.length > 0 ? (
        <ul className="space-y-0.5 [overflow-wrap:anywhere]">
          {log.entries.map(({ text, reason, count }) => (
            <li key={text}>
              {text} — {REASON_LABELS[reason]} · {count}회
            </li>
          ))}
        </ul>
      ) : log.error ? null : (
        <p>모은 문장이 없어요</p>
      )}
    </div>
  );
}
