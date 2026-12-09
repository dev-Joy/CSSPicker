import { act } from 'react';
import { vi } from 'vitest';

// 테스트 전용 rAF 제어 헬퍼. 슬라이더 입력 합치기(FR-7) 검증 시 프레임 실행 시점을 직접 정한다.

export type ManualRaf = {
  readonly pendingCount: () => number;
  flushFrame(): void;
  restore(): void;
};

export const installManualRaf = (): ManualRaf => {
  const callbacks = new Map<number, FrameRequestCallback>();
  let nextId = 1;

  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => {
    const id = nextId;
    nextId += 1;
    callbacks.set(id, callback);
    return id;
  });
  vi.stubGlobal('cancelAnimationFrame', (id: number): void => {
    callbacks.delete(id);
  });

  return {
    pendingCount: () => callbacks.size,
    flushFrame() {
      const frame = [...callbacks.values()];
      callbacks.clear();
      for (const callback of frame) {
        act(() => callback(0));
      }
    },
    restore() {
      vi.unstubAllGlobals();
    },
  };
};
