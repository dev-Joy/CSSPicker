import type { StructuredRequest } from '@csspicker/shared';

// INT-20261229-215442 — 확정된 구조화 요청 타입 최소 유지.

/** 확정한 구조화 요청. 부모를 바꾸는 요청이 있으면 부모의 직계 자식 수도 있다. */
export type ConfirmedStructured = {
  readonly requests: readonly StructuredRequest[];
  readonly parentCount?: number;
};
