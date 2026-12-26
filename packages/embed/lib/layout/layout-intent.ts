// INT-20261225-011031 §6.5 — 배치 컨트롤과 문장 해석이 함께 쓰는 배치 의도.

export type LayoutIntent = { readonly source: string } & (
  | { readonly kind: 'direction'; readonly value: 'row' | 'column' | 'flex' }
  | { readonly kind: 'columns'; readonly count: number }
  | {
      readonly kind: 'gap';
      readonly axis: 'both' | 'horizontal' | 'vertical';
      readonly value: string;
    }
  | {
      readonly kind: 'align';
      readonly axis: 'horizontal' | 'vertical' | 'choose';
      readonly value: 'start' | 'center' | 'end';
    }
  | { readonly kind: 'distribute' }
);

/** 애매한 요청에서 사용자가 고른 답. 편집 항목 동안 유지한다. */
export type LayoutAnswers = {
  readonly target?: 'parent' | 'self';
  readonly axis?: 'horizontal' | 'vertical' | 'both';
};

/** 사용자에게 물어볼 것. inside 는 부모를 바꿀 수 없어 안쪽만 제안하는 경우다. */
export type LayoutChoice = 'target' | 'inside' | 'axis';

/** 같은 키의 의도는 마지막 것만 쓴다. 가로·세로·개수는 서로를 대신한다. */
export const layoutIntentKey = (intent: LayoutIntent): string =>
  intent.kind === 'direction' || intent.kind === 'columns'
    ? 'display'
    : 'axis' in intent
      ? `${intent.kind}:${intent.axis}`
      : intent.kind;

/** 나중 조작이 이기도록 뒤로 옮긴다. 정렬·간격은 배치가 정해져야 하므로 배치는 앞자리에 둔다. */
export const mergeLayoutIntents = (
  earlier: readonly LayoutIntent[],
  later: readonly LayoutIntent[],
): readonly LayoutIntent[] => {
  if (earlier.length === 0) {
    return later;
  }
  const merged = [...earlier];
  for (const intent of later) {
    const key = layoutIntentKey(intent);
    const at = merged.findIndex((entry) => layoutIntentKey(entry) === key);
    if (key !== 'display') {
      merged.splice(at, at < 0 ? 0 : 1);
      merged.push(intent);
    } else if (at >= 0) {
      merged[at] = intent;
    } else {
      merged.unshift(intent);
    }
  }
  return merged;
};
