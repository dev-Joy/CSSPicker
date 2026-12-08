// INT-20261206-145500 FR-2·§6.1 — Property-based 퍼징 공통 실행 옵션.
// 고정 시드 기본값으로 100% 재현 가능하고, CSSPICKER_FUZZ_RUNS/CSSPICKER_FUZZ_SEED 로 오버라이드한다.
// FR-6·FR-7 성능 예산 배율(CSSPICKER_PERF_BUDGET_SCALE)도 함께 제공한다.

export type FuzzConfig = {
  readonly numRuns: number;
  readonly seed: number;
};

const DEFAULT_NUM_RUNS = 1000;
const MIN_NUM_RUNS = 100;
const DEFAULT_SEED = 20261206;

const readEnv = (): Record<string, string | undefined> =>
  (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env ?? {};

const parseNonNegativeInt = (raw: string | undefined): number | null => {
  if (raw === undefined) {
    return null;
  }
  const trimmed = raw.trim();
  if (!/^\d+$/.test(trimmed)) {
    return null;
  }
  const value = Number.parseInt(trimmed, 10);
  return Number.isSafeInteger(value) ? value : null;
};

export const readFuzzConfig = (): FuzzConfig => {
  const env = readEnv();
  const parsedRuns = parseNonNegativeInt(env.CSSPICKER_FUZZ_RUNS);
  const parsedSeed = parseNonNegativeInt(env.CSSPICKER_FUZZ_SEED);
  return {
    numRuns: Math.max(MIN_NUM_RUNS, parsedRuns ?? DEFAULT_NUM_RUNS),
    seed: parsedSeed ?? DEFAULT_SEED,
  };
};

/** CSSPICKER_PERF_BUDGET_SCALE(양의 유한수, 기본 1) — 성능 예산 배율. */
export const readPerfBudgetScale = (): number => {
  const parsed = Number(readEnv().CSSPICKER_PERF_BUDGET_SCALE ?? '1');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};
