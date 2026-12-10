import { useEffect, useState, type RefObject } from 'react';

// INT-20261210-003123 FR-09 — 관측 대상 요소의 content 폭(px).
// ResizeObserver 미지원·미관측 환경(단위 테스트)에서는 fallback 을 그대로 돌려준다.

export const useElementWidth = (ref: RefObject<HTMLElement | null>, fallback: number): number => {
  const [width, setWidth] = useState(fallback);

  useEffect(() => {
    const element = ref.current;
    if (element === null || typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const observer = new ResizeObserver((entries) => {
      const rect = entries.at(-1)?.contentRect;
      if (rect === undefined) {
        return;
      }
      // 1px 미만 변화는 무시해 렌더 반복을 막는다.
      setWidth((current) => (Math.abs(current - rect.width) < 1 ? current : rect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return width;
};
