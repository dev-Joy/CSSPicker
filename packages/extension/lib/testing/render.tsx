import { act, type ReactElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// 테스트 전용 React 19 렌더 헬퍼. @testing-library 미도입(신규 의존성 금지) — react `act` + createRoot.

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export type RenderResult = {
  readonly container: HTMLElement;
  readonly root: Root;
  rerender(element: ReactElement): void;
  unmount(): void;
};

export const render = (element: ReactElement): RenderResult => {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  act(() => {
    root.render(element);
  });

  return {
    container,
    root,
    rerender(next) {
      act(() => {
        root.render(next);
      });
    },
    unmount() {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
};

/** 공통 정리: 컴포넌트 트리 해제 후 body 비우기. */
export const cleanupDom = (): void => {
  document.body.innerHTML = '';
};
