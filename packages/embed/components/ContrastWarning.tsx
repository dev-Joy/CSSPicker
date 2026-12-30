import { useEffect, useState } from 'react';
import { formatRatio, isLow } from '../lib/contrast/contrast';
import type { ContrastWarning as ContrastWarningResult } from '../lib/contrast/measure-contrast';
import { Banner } from './ui';

// INT-20261225-011042 — 대비 경고. 알리기만 하고 확정·전송을 막지 않는다.

/** 값이 이만큼 그대로일 때만 읽어 준다. */
const ANNOUNCE_DELAY_MS = 1000;

const textOf = (warning: ContrastWarningResult): string => {
  if (warning.kind === 'unknown') {
    return '대비 확인 불가: 실제로 보이는 색을 알 수 없습니다';
  }
  const { after, threshold, before } = warning;
  const known = before?.reading.kind === 'ratio' ? before.reading.ratio : null;
  const beforeText = known === null ? '변경 전: 확인 불가' : `변경 전 ${formatRatio(known)}:1`;
  const wasLow = before !== null && known !== null && isLow(known, before.threshold);
  return `대비가 낮아 읽기 어려울 수 있습니다: ${beforeText} → 변경 후 ${formatRatio(after)}:1 (기준 ${threshold}:1)${
    wasLow ? '. 변경 전부터 대비가 낮았습니다' : ''
  }`;
};

export type ContrastWarningProps = {
  readonly warning: ContrastWarningResult | null;
};

export function ContrastWarning({ warning }: ContrastWarningProps) {
  const text = warning === null ? '' : textOf(warning);
  const [announced, setAnnounced] = useState('');

  useEffect(() => {
    // 다시 재는 동안 문구가 잠깐 비므로, 비우는 것도 미뤄 같은 문구를 또 읽지 않게 한다.
    const blank = setTimeout(() => setAnnounced((now) => (now === text ? now : '')), 0);
    const fill = setTimeout(() => setAnnounced(text), ANNOUNCE_DELAY_MS);
    return () => {
      clearTimeout(blank);
      clearTimeout(fill);
    };
  }, [text]);

  return (
    <>
      {warning === null ? null : (
        <Banner
          as="p"
          tone={warning.kind === 'low' ? 'warning' : 'neutral'}
          density="compact"
          className="[overflow-wrap:anywhere]"
          data-contrast-warning={warning.kind}
        >
          {text}
        </Banner>
      )}
      <p role="status" className="sr-only">
        {announced}
      </p>
    </>
  );
}
