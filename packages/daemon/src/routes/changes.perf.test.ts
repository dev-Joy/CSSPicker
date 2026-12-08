import { monitorEventLoopDelay } from 'node:perf_hooks';
import { afterEach, describe, expect, it } from 'vitest';
import { readPerfBudgetScale } from '../../../shared/src/testing/fuzz.js';
import { startTestDaemon, type TestDaemon } from '../testing/daemon-harness.js';
import { draftInput } from '../testing/fixtures.js';

// INT-20261206-145500 FR-6·§6.3 — 데몬 이벤트 루프 지연 p99 가드.
// 워밍업 5회 → reset() → 동시 24건 × 3라운드 부하 → p99 <= 50ms * readPerfBudgetScale 단언.
// 기존 부하 테스트(changes.load.test.ts)의 데몬 부팅·페이로드 헬퍼(startTestDaemon·draftInput)를
// import 재사용한다(파일 내부 로컬 헬퍼는 export 되지 않아 수정 없이 재사용할 수 없다).

const CONCURRENCY = 24;
const ROUNDS = 3;
const WARMUP = 5;
const BUDGET_MS = 50;

describe('FR-6 데몬 이벤트 루프 지연 p99 가드', () => {
  let daemon: TestDaemon | undefined;

  afterEach(async () => {
    await daemon?.stop();
    daemon = undefined;
  });

  it('동시 24 × 3라운드 부하에서 p99 지연이 예산 이하이고 5xx 응답이 없다', async () => {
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

      const rounds = await Promise.all(
        Array.from({ length: ROUNDS }, async (_, round) =>
          Promise.all(
            Array.from({ length: CONCURRENCY }, (_, index) =>
              daemon!.json('POST', '/changes', {
                items: [
                  draftInput({ changes: [], rawCss: `.perf-${round}-${index} { color: red; }` }),
                  draftInput({ changes: [], styleRequest: `perf ${round} ${index}` }),
                ],
              }),
            ),
          ),
        ),
      );
      const responses = rounds.flat();

      const p50 = histogram.percentile(50) / 1e6;
      const p99 = histogram.percentile(99) / 1e6;
      const max = histogram.max / 1e6;
      console.log(
        `[perf][event-loop] p50=${p50.toFixed(2)}ms p99=${p99.toFixed(2)}ms max=${max.toFixed(2)}ms budget=${budgetMs}ms scale=${scale} requests=${responses.length} samples=${histogram.count}`,
      );

      expect(responses.every((response) => response.status < 500)).toBe(true);
      // 표본이 0이면 percentile(99)=0 으로 무조건 통과하는 취약점 차단(플래키 방지용 최소 하한만).
      expect(histogram.count).toBeGreaterThan(0);
      expect(p99).toBeGreaterThan(0);
      expect(p99).toBeLessThanOrEqual(budgetMs);
    } finally {
      histogram.disable();
    }
  }, 120_000);
});
