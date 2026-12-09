import { monitorEventLoopDelay } from 'node:perf_hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { readPerfBudgetScale } from '../../../shared/src/testing/fuzz.js';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';

// INT-20261206-145500 FR-6·§6.3 — 데몬 이벤트 루프 지연 p99 가드.
// 워밍업 5회 → reset() → 동시 24건 × 18라운드(라운드 간 150ms) 부하 → p99 <= 50ms * readPerfBudgetScale 단언.
// 기존 부하 테스트(changes.load.test.ts)의 데몬 부팅·페이로드 헬퍼(startTestDaemon·draftInput)를
// import 재사용한다(파일 내부 로컬 헬퍼는 export 되지 않아 수정 없이 재사용할 수 없다).

const CONCURRENCY = 24;
const ROUNDS = 18;
const ROUND_DELAY_MS = 150; // 18×150ms=2.7s ≥ 1초, 10ms 해상도 표본 ≈250
const WARMUP = 5;
const BUDGET_MS = 50;
const MIN_SAMPLES = 50;

const delay = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('FR-6 데몬 이벤트 루프 지연 p99 가드', () => {
  let daemon: TestDaemon | undefined;

  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('동시 24 × 18라운드 부하에서 p99 지연이 예산 이하이고 5xx 응답이 없다', async () => {
    daemon = await startTestDaemon();
    const histogram = monitorEventLoopDelay({ resolution: 10 });
    const scale = readPerfBudgetScale();
    const budgetMs = BUDGET_MS * scale;
    try {
      histogram.enable();
      for (let round = 0; round < WARMUP; round += 1) {
        const warmup = await daemon.json('POST', '/changes', {
          items: [draftInput({ rawCss: `.warmup-${round} { color: gray; }` })],
        });
        expect(warmup.status).toBeLessThan(500);
      }
      histogram.reset();

      const responses: Awaited<ReturnType<TestDaemon['json']>>[] = [];
      for (let round = 0; round < ROUNDS; round += 1) {
        const batch = await Promise.all(
          Array.from({ length: CONCURRENCY }, (_, index) =>
            daemon!.json('POST', '/changes', {
              items: [
                draftInput({ changes: [], rawCss: `.perf-${round}-${index} { color: red; }` }),
                draftInput({ changes: [], styleRequest: `perf ${round} ${index}` }),
              ],
            }),
          ),
        );
        responses.push(...batch);
        await delay(ROUND_DELAY_MS);
      }

      const sampleCount = histogram.count;
      const p50 = histogram.percentile(50) / 1e6;
      const p99 = histogram.percentile(99) / 1e6;
      const max = histogram.max / 1e6;
      console.log(
        `[perf][event-loop] p50=${p50.toFixed(2)}ms p99=${p99.toFixed(2)}ms max=${max.toFixed(2)}ms budget=${budgetMs}ms scale=${scale} requests=${responses.length} samples=${sampleCount}`,
      );

      expect(responses.every((response) => response.status < 500)).toBe(true);
      expect(responses.filter((response) => response.status === 429)).toHaveLength(0); // AC-6: 큐 상한 미만
      // 표본 하한 미달이면 percentile(99) 분해능이 무의미하다 — 통계 유효성과 성능 판정을 분리한다.
      expect(
        sampleCount,
        `표본 부족: samples=${sampleCount} < MIN_SAMPLES=${MIN_SAMPLES} (${ROUNDS}라운드 × ${ROUND_DELAY_MS}ms, 10ms 해상도)`,
      ).toBeGreaterThanOrEqual(MIN_SAMPLES);
      expect(p99).toBeGreaterThan(0);
      expect(p99).toBeLessThanOrEqual(budgetMs);
    } finally {
      histogram.disable();
    }
  }, 120_000);
});
