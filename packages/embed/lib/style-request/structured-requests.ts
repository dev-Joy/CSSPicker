import { MAX_STRUCTURED_REQUESTS, MAX_STRUCTURED_REQUEST_DECLARATIONS } from '@csspicker/shared';
import type { StructuredRequest } from '@csspicker/shared';
import type { InlineStyleLayoutResult } from '../messages/types';
import { viewportLabelOf } from './condition-phrases';
import type { ParsedStyleDeclaration, StyleRequestFailure } from './parse-style-request';
import { transitionValueOf, TRANSITION_SECONDS } from './state-phrases';
import type { ParsedStructuredRequest } from './style-choice';

// INT-20261225-011034 — 미리보지 않고 확정하면 저장하는 요청과, 상태별 값을 다루는 규칙.

/** 확정한 구조화 요청. 부모를 바꾸는 요청이 있으면 부모의 직계 자식 수도 있다. */
export type ConfirmedStructured = {
  readonly requests: readonly StructuredRequest[];
  readonly parentCount?: number;
};

const EMPTY_HINT = '바꿀 값을 찾지 못했어요. 원하는 값을 적어 주세요. 예: 모바일에서는 글자 14px';
const TOO_MANY_HINT = `화면 크기·위치 요청은 한 번에 ${MAX_STRUCTURED_REQUESTS}개까지예요. 나눠서 적어 주세요`;

/**
 * 화면에서 계산한 배치를 선언으로 바꿔 저장할 요청을 만든다. 배치를 정하지 못한 요청은 넣지 않는다.
 * `layouts` 는 배치가 있는 요청만 순서대로 담는다.
 */
export const buildStructuredRequests = (
  structured: readonly ParsedStructuredRequest[],
  layouts: readonly InlineStyleLayoutResult[],
): ConfirmedStructured & { readonly failures: readonly StyleRequestFailure[] } => {
  const requests: StructuredRequest[] = [];
  const failures: StyleRequestFailure[] = [];
  let parentCount: number | undefined;
  let at = 0;
  const fail = (input: string, hint: string): void => {
    failures.push({
      input,
      reason: 'condition-unclear',
      deferredToAgent: true,
      isScoped: true,
      hint,
    });
  };
  for (const { intents, ...request } of structured) {
    if (intents === undefined) {
      requests.push(request);
      continue;
    }
    const layout = layouts[at];
    at += 1;
    if (layout === undefined || layout.choices.length > 0 || layout.failures.length > 0) {
      continue;
    }
    const valuesOf = (
      ...lists: readonly (readonly { readonly property: string; readonly value: string }[])[]
    ) =>
      Array.from(
        new Map(lists.flat().map(({ property, value }) => [property, value])),
        ([property, value]) => ({ property, value }),
      );
    const self = valuesOf(request.declarations, layout.declarations);
    const parent = valuesOf(layout.parentDeclarations);
    if (self.length + parent.length === 0) {
      fail(request.text, EMPTY_HINT);
      continue;
    }
    if (self.length > 0) {
      requests.push({ ...request, declarations: self });
    }
    if (parent.length > 0) {
      requests.push({ ...request, target: 'parent', declarations: parent });
      parentCount = Math.max(layout.affectedCount, 1);
    }
  }
  if (
    requests.length > MAX_STRUCTURED_REQUESTS ||
    requests.some(({ declarations }) => declarations.length > MAX_STRUCTURED_REQUEST_DECLARATIONS)
  ) {
    for (const input of new Set(requests.map(({ text }) => text))) {
      fail(input, TOO_MANY_HINT);
    }
    return { requests: [], failures };
  }
  return { requests, failures, ...(parentCount === undefined ? {} : { parentCount }) };
};

/** 같은 속성이라도 상태가 다르면 다른 값이다. 적용하지 않은 속성도 이 이름으로 알린다. */
export const stateKeyOf = ({
  property,
  state,
}: Pick<ParsedStyleDeclaration, 'property' | 'state'>): string =>
  state === undefined ? property : `${state}:${property}`;

/** `부드럽게` 의 대상을 지금 남은 상태 값에 맞춘다. 남은 것이 없으면 뺀다. */
export const withTransition = (
  declarations: readonly ParsedStyleDeclaration[],
): readonly ParsedStyleDeclaration[] => {
  const changed = declarations.filter(({ state }) => state !== undefined);
  return declarations.flatMap((entry) =>
    entry.property !== 'transition'
      ? [entry]
      : changed.length === 0
        ? []
        : [{ ...entry, value: transitionValueOf(changed.map(({ property }) => property)) }],
  );
};

const STATE_NOTES = {
  hover: '요소에 마우스를 올려 확인하세요',
  focus: '요소에 포커스를 두면 보입니다',
  active: '누르는 동안에만 바뀝니다. 클릭한 뒤 유지되지 않습니다',
} as const;

/** 어떻게 확인하고 언제 저장되는지 알리는 문구. */
export const scopeNotesOf = (
  declarations: readonly ParsedStyleDeclaration[],
  requests: readonly StructuredRequest[],
): readonly string[] => {
  const responsive = requests.filter(({ kind }) => kind === 'responsive');
  const labels = responsive.map(({ viewport = {} }) => viewportLabelOf(viewport));
  return [
    ...(['hover', 'focus', 'active'] as const)
      .filter((state) => declarations.some((entry) => entry.state === state))
      .map((state) => STATE_NOTES[state]),
    ...(declarations.some(({ property }) => property === 'transition')
      ? [`${TRANSITION_SECONDS}초 동안 부드럽게 바뀝니다`]
      : []),
    ...(labels.length === 0
      ? []
      : [
          `${[...new Set(labels)].join(', ')}에서만 적용되도록 전달합니다. 지금 화면에서는 바뀌지 않습니다`,
        ]),
    ...(requests.length > responsive.length
      ? ['미리보지 않고, 확정하면 에이전트에 전달합니다']
      : []),
  ];
};
