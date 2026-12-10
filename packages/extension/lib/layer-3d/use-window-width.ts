import { useEffect, useState } from 'react';

// INT-20261210-003123 FR-09 — 창 폭(px) 관측. 밴드 경계(1180/900/720)는 body content 폭
// (innerWidth − 16)이 아니라 창 폭 기준이므로 window.innerWidth 를 그대로 쓴다.
// window 부재(SSR·단위 테스트) 환경에서는 fallback 을 반환한다.

const currentWindowWidth = (fallback: number): number => {
  if (typeof window === 'undefined' || !Number.isFinite(window.innerWidth)) {
    return fallback;
  }
  return window.innerWidth;
};

export const useWindowWidth = (fallback: number): number => {
  const [width, setWidth] = useState(() => currentWindowWidth(fallback));

  useEffect(() => {
    if (typeof window === 'undefined') {
      return undefined;
    }
    const onResize = (): void => {
      const next = currentWindowWidth(fallback);
      // 값이 같으면 상태를 유지해 불필요한 리렌더를 막는다.
      setWidth((current) => (current === next ? current : next));
    };
    window.addEventListener('resize', onResize);
    // 마운트 시점의 실제 창 폭으로 1회 동기화한다(초기값 이후 변경 대비).
    onResize();
    return () => window.removeEventListener('resize', onResize);
  }, [fallback]);

  return width;
};
