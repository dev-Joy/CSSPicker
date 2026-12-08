import type { CDPSession } from '@playwright/test';
import { readPerfBudgetScale } from '../../packages/shared/src/testing/fuzz';

// INT-20261206-145500 FR-7·§6.3 — Playwright CDP Performance.getMetrics 2단계 계측 헬퍼.
// Chrome DevTools Protocol 은 Chromium 전용이므로 호출부에서 browserName 을 확인한다.

export type CdpPerfSnapshot = {
  /** JSHeapUsedSize (bytes) */
  readonly jsHeapUsedSize: number;
  /** LayoutDuration (seconds, 누적) */
  readonly layoutDuration: number;
};

export type CdpPerfBudgets = {
  /** JSHeapUsedSize 순증가 허용폭(bytes) — 기본 15MB * scale */
  readonly heapDelta: number;
  /** LayoutDuration 누적 증가 허용폭(seconds) — 기본 0.5s * scale */
  readonly layoutDelta: number;
  /** true 면 임계 초과를 실패로 단언(2단계 차단 모드) */
  readonly enforce: boolean;
};

const MB = 1024 * 1024;

export const readCdpPerf = async (cdp: CDPSession): Promise<CdpPerfSnapshot> => {
  const { metrics } = await cdp.send('Performance.getMetrics');
  // 메트릭 키가 사라지면 0 으로 대체하지 않고 즉시 실패시킨다(enforce/warn 모드 모두에서
  // 0/0 통과로 가드가 무력화되는 것을 막는다).
  const valueOf = (name: string): number => {
    const metric = metrics.find((entry) => entry.name === name);
    if (metric === undefined) {
      throw new Error(
        `[cdp-perf] metric not found: ${name} (CDP Performance.getMetrics 계약 변경?)`,
      );
    }
    return metric.value;
  };
  return {
    jsHeapUsedSize: valueOf('JSHeapUsedSize'),
    layoutDuration: valueOf('LayoutDuration'),
  };
};

export const perfBudgets = (): CdpPerfBudgets => {
  const scale = readPerfBudgetScale();
  return {
    heapDelta: 15 * MB * scale,
    layoutDelta: 0.5 * scale,
    enforce: process.env.CSSPICKER_CDP_PERF_ENFORCE === '1',
  };
};
