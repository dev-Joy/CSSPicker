import type { LayoutAnswers } from './layout-intent';

// INT-20261225-011031 §6.3 — 부모와 선택 요소 중 배치를 바꿀 상자를 정한다.

export type LayoutTargetInput = {
  /** html·body 이거나 부모가 없으면 false. */
  readonly parentAllowed: boolean;
  readonly parentChildCount: number;
  readonly selfChildCount: number;
  readonly answer?: LayoutAnswers['target'];
};

export const chooseLayoutTarget = ({
  parentAllowed,
  parentChildCount,
  selfChildCount,
  answer,
}: LayoutTargetInput): 'parent' | 'self' | 'choose' | 'inside' | 'blocked' => {
  if (answer === 'self' || (answer === 'parent' && parentAllowed)) {
    return answer;
  }
  if (selfChildCount < 2) {
    return parentAllowed ? 'parent' : 'blocked';
  }
  if (!parentAllowed) {
    return 'inside';
  }
  return parentChildCount < 2 ? 'self' : 'choose';
};
