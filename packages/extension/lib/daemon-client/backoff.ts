import { BACKOFF } from '@csspicker/shared';

// spec §6.4.6 [초안] — 초기 500ms, 배수 2, 상한 30000ms, ±20% 지터

/** attempt(0부터) 번째 재연결 지연(ms). rand 는 [0, 1) 난수원(테스트 주입). */
export const computeBackoffDelay = (attempt: number, rand: () => number = Math.random): number => {
  const safeAttempt = Number.isFinite(attempt) && attempt > 0 ? Math.floor(attempt) : 0;
  const base = Math.min(BACKOFF.maxMs, BACKOFF.initialMs * BACKOFF.factor ** safeAttempt);
  const jitter = 1 + (rand() * 2 - 1) * BACKOFF.jitter;
  return Math.round(base * jitter);
};
