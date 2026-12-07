// spec §6.3 · FR-06 — 데몬 전역 in-flight 요청 슬롯과 단일 요청 내 항목 동시성 제한.

export const MAX_GLOBAL_INFLIGHT_REQUESTS = 16;
export const PIPELINE_ITEM_CONCURRENCY = 8;
export const CONCURRENCY_RETRY_AFTER_MS = 1_000;

export type InFlightLimiter = {
  /** 슬롯 획득. 상한 도달 시 false(호출부는 429 concurrency-limit). */
  tryAcquire(): boolean;
  /** 슬롯 해제. 0 밑으로 내려가지 않는다(중복 release 방어). */
  release(): void;
  current(): number;
};

export const createInFlightLimiter = (limit = MAX_GLOBAL_INFLIGHT_REQUESTS): InFlightLimiter => {
  let inFlight = 0;
  return {
    tryAcquire() {
      if (inFlight >= limit) {
        return false;
      }
      inFlight += 1;
      return true;
    },
    release() {
      if (inFlight > 0) {
        inFlight -= 1;
      }
    },
    current() {
      return inFlight;
    },
  };
};

/**
 * 항목 배열을 `concurrency` 개 워커로 처리하되 결과 순서를 입력 순서로 보존한다.
 * 개별 실패는 Promise.all 과 동일하게 첫 reject 로 전파된다.
 */
export const mapWithConcurrency = async <T, R>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> => {
  const results = new Array<R>(items.length);
  const workerCount = Math.max(1, Math.min(Math.floor(concurrency), items.length));
  let next = 0;
  const workers = Array.from({ length: workerCount }, async () => {
    for (;;) {
      const index = next;
      next += 1;
      if (index >= items.length) {
        return;
      }
      const item = items[index] as T;
      results[index] = await fn(item, index);
    }
  });
  await Promise.all(workers);
  return results;
};
