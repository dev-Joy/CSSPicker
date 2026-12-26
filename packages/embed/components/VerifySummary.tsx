import type { VerificationView } from '../lib/verify/use-applied-verification';
import type { VerifyResult } from '../lib/verify/verify-applied';
import { Button } from './ui';

// INT-20261225-011035 FR-9·FR-10·FR-13 — 반영 결과 요약과 항목별 결과.

const UNKNOWN_TEXTS = {
  'not-found': '화면에서 요소를 찾지 못했습니다',
  ambiguous: '같은 요소가 여러 개입니다',
  'preview-active': '다른 미리보기가 켜져 있습니다',
  busy: '마우스를 떼고 다시 확인해 주세요',
  'not-comparable': '화면 값과 비교할 수 없는 값입니다',
} as const;

const linesOf = (result: VerifyResult): readonly string[] => {
  switch (result.kind) {
    case 'mismatch':
      return result.diffs.map(
        ({ property, expected, actual }) => `${property}: 요청 ${expected} / 현재 ${actual}`,
      );
    case 'unknown':
      return [
        `확인 불가 — ${
          result.reason === 'state'
            ? `${result.state} 상태는 직접 확인해 주세요`
            : UNKNOWN_TEXTS[result.reason]
        }`,
      ];
    default:
      return [];
  }
};

export type VerifyOutcomeProps = {
  readonly result: VerifyResult | undefined;
  readonly onRecheck: () => void;
};

export function VerifyOutcome({ result, onRecheck }: VerifyOutcomeProps) {
  if (result === undefined) {
    return null;
  }
  if (result.kind === 'checking') {
    return <p className="cp-live text-xs text-slate-600">확인 중…</p>;
  }
  const lines = linesOf(result);
  return lines.length === 0 ? null : (
    <div className="flex flex-wrap items-center gap-1.5 text-xs" data-verify={result.kind}>
      <div className="min-w-0 [overflow-wrap:anywhere] text-slate-700">
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </div>
      <Button variant="secondary" size="xs" onClick={onRecheck}>
        다시 확인
      </Button>
    </div>
  );
}

export function VerifySummary({ summary, restored, recheck }: VerificationView) {
  if (summary === null) {
    return null;
  }
  const { done, total, matched, unknown } = summary;
  return (
    <div className="space-y-1.5">
      {/* 확인 중에는 비워 두고 확정될 때 한 번만 읽히게 한다. */}
      <p role="status" className="font-medium text-slate-800" data-verify-summary="">
        {done
          ? `${total}건 중 ${matched}건 반영됨${unknown > 0 ? ` · ${unknown}건 확인 불가` : ''}`
          : null}
      </p>
      {restored
        .filter(({ result }) => result.kind === 'mismatch' || result.kind === 'unknown')
        .map(({ id, selector, result }) => (
          <div key={id} className="text-xs" data-verify-restored={id}>
            <code className="[overflow-wrap:anywhere]">{selector}</code>
            <VerifyOutcome result={result} onRecheck={() => recheck(id)} />
          </div>
        ))}
    </div>
  );
}
