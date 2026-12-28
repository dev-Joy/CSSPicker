import type { PseudoState } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { parseStyleRequest } from '../lib/style-request/parse-style-request';
import { changesOf, cleanupPanel, setup } from './testing/state-panel';

// INT-20261225-011034 AC-22~AC-24 — 확정하기 전후 어느 때에 항목 상태를 바꿔도, 처음부터 그 상태에서
// 미리보고 확정한 것과 같은 결과가 저장되는지 전수로 본다. 기대값은 적지 않고 공통 규칙으로 판정한다.

afterEach(cleanupPanel);

type Panel = Awaited<ReturnType<typeof setup>>;
type Moment = 'typed' | 'previewed' | 'ai offered' | 'ai generating' | 'ai shown' | 'confirmed';

const MOMENTS: readonly Moment[] = [
  'typed',
  'previewed',
  'ai offered',
  'ai generating',
  'ai shown',
  'confirmed',
];
const PATHS: readonly (readonly [PseudoState, ...PseudoState[]])[] = [
  ['default', 'hover'],
  ['hover', 'default'],
  ['hover', 'focus'],
  ['default', 'hover', 'default'],
];
const TEXTS = [
  '배경 초록색',
  '평소에는 배경 초록색',
  '마우스 올리면 배경 빨간색',
  '배경 초록색, 마우스 올리면 배경 빨간색',
  '배경 파란색, 마우스 올리면 배경 빨간색, 부드럽게 바뀌게',
  '모바일에서는 글자 14px',
  '가로로 나란히',
  '위에 고정해줘',
  '보기 좋게 꾸며줘',
  '평소에는 보기 좋게 꾸며줘',
  '보기 좋게 꾸며줘, 마우스 올리면 배경 빨간색',
] as const;

const AI = 'AI로 미리보기';
const AI_VALUES = { opacity: '0.5', 'background-color': 'purple' };
const AI_PATCHES = [
  {
    target: 'self' as const,
    declarations: Object.entries(AI_VALUES).map(([property, value]) => ({ property, value })),
  },
];
const usesAi = (text: string): boolean => text.includes('보기 좋게');
const isLayout = (text: string): boolean => text === '가로로 나란히';
/** 기본 상태가 아니면 평소 값은 AI 에 맡기지 않는다. */
const offersAi = (text: string, state: PseudoState): boolean =>
  usesAi(text) && !(state !== 'default' && text.startsWith('평소'));

const answer = async (panel: Panel): Promise<void> => {
  if (panel.find('화면 위에 고정') !== undefined) {
    await panel.click('화면 위에 고정');
  }
};

const savedOf = (panel: Panel) =>
  panel.items().map((item) => ({
    changes: changesOf(item),
    parent: item.parentChange?.changes.map(({ property, after }) => [property, after]) ?? [],
    requests: item.structuredRequests ?? [],
  }));
const statesOf = (panel: Panel) =>
  panel.items().map(({ styleContext }) => styleContext.pseudoState ?? 'default');
/** 규칙과 인라인으로 화면에 보인 값의 수. */
const shownCount = (panel: Panel): number =>
  panel.stateRules().join('').split('!important').length - 1 + panel.one.style.length;

/** 보이는 결과를 확정하고, 확정 전후의 안내와 저장된 값을 모은다. */
const confirmShown = async (panel: Panel) => {
  await answer(panel);
  const before = panel.status();
  const shown = shownCount(panel);
  await panel.click('확정');
  return {
    shown,
    notices: `${before} ${panel.status()}`,
    saved: savedOf(panel),
    states: statesOf(panel),
  };
};

const hasAi = (panel: Panel): boolean => panel.status().includes('AI 미리보기 적용됨');

type Direct = Pick<Awaited<ReturnType<typeof confirmShown>>, 'saved' | 'states'>;
const directResults = new Map<string, Direct>();

/** 처음부터 그 상태에서 미리보고 확정한 결과. 여러 칸이 같은 결과를 쓴다. */
const directResult = async (text: string, state: PseudoState, withAi: boolean): Promise<Direct> => {
  const key = JSON.stringify([text, state, withAi]);
  const known = directResults.get(key);
  if (known !== undefined) {
    return known;
  }
  const panel = await setup({ aiPatches: AI_PATCHES });
  await panel.setState(state);
  await panel.preview(text);
  if (withAi) {
    await panel.click(AI);
    expect(hasAi(panel)).toBe(true);
  }
  const { saved, states } = await confirmShown(panel);
  cleanupPanel();
  directResults.set(key, { saved, states });
  return { saved, states };
};

/** 이 구절이 뜻하는 값이 저장됐는지. */
const isSaved = (clause: string, saved: ReturnType<typeof savedOf>): boolean => {
  const values = saved.flatMap(({ changes }) => Object.entries(changes));
  const holds = (property: string, value?: string): boolean =>
    values.some(([name, after]) => name === property && (value ?? after) === after);
  if (usesAi(clause)) {
    return holds('opacity', AI_VALUES.opacity);
  }
  if (clause === '부드럽게 바뀌게') {
    return holds('transition');
  }
  const { declarations } = parseStyleRequest(clause);
  return (
    (declarations.length > 0 &&
      declarations.every(({ property, value }) => holds(property, value))) ||
    saved.some(
      ({ parent, requests }) =>
        requests.some((request) => request.text === clause) ||
        (isLayout(clause) && parent.length > 0),
    )
  );
};

const CELLS = TEXTS.flatMap((text) =>
  MOMENTS.flatMap((moment) =>
    PATHS.filter(([first]) =>
      moment === 'previewed'
        ? !usesAi(text)
        : moment.startsWith('ai')
          ? offersAi(text, first)
          : true,
    ).map((path) => [text, moment, path.join(' → '), path] as const),
  ),
);

describe('상태 전환 (INT-20261225-011034)', () => {
  it.each(CELLS)('%s | %s | %s', async (text, moment, _name, [first, ...rest]) => {
    const panel = await setup({ aiPatches: AI_PATCHES });
    await panel.setState(first);
    let release = async (): Promise<void> => undefined;
    let result: Awaited<ReturnType<typeof confirmShown>> | null = null;
    if (moment === 'typed') {
      await panel.type(text);
    } else {
      await panel.preview(text);
      await answer(panel);
    }
    if (moment === 'ai generating') {
      release = panel.holdAi();
    }
    if (moment.startsWith('ai') && moment !== 'ai offered') {
      await panel.click(AI);
    }
    if (moment === 'confirmed') {
      if (offersAi(text, first)) {
        await panel.click(AI);
      }
      const confirmed = await confirmShown(panel);
      // 저장할 것이 없던 문장은 확정되지 않고 그대로 남는다.
      const isStored = confirmed.saved.some(
        ({ changes, parent, requests }) =>
          Object.keys(changes).length + parent.length + requests.length > 0,
      );
      result = isStored ? confirmed : null;
    }

    for (const state of rest) {
      await panel.setState(state);
    }
    await release();

    const last = rest.at(-1) ?? first;
    if (result === null) {
      if (moment === 'typed') {
        await panel.click('미리보기 적용');
      }
      const isAiShown = hasAi(panel);
      if (usesAi(text) && !isAiShown) {
        // 중단한 AI 는 다시 권하거나 쓸 수 없는 이유를 알린다.
        expect(panel.find(AI) !== undefined).toBe(offersAi(text, last));
      }
      if (text === '보기 좋게 꾸며줘' && /generating|shown/.test(moment)) {
        expect(isAiShown).toBe(true);
      }
      result = await confirmShown(panel);
      const { saved, states } = result;
      const { shown, notices } = result;
      const isClean = [
        panel.stateRules(),
        panel.one.getAttribute('style'),
        panel.one.parentElement?.getAttribute('style'),
      ];
      expect(isClean).toEqual([[], null, null]);
      cleanupPanel();
      expect({ saved, states }).toEqual(await directResult(text, last, isAiShown));
      expectAccounted(text, shown, notices, saved);
      return;
    }
    // 확정한 뒤에는 저장한 값이 그대로이고, 다시 확정해도 늘지 않는다.
    // 화면 크기·위치 요청만은 항목이 기본 상태를 벗어나면 지운다(FR-22).
    const kept = result.saved.map((entry) => ({ ...entry, requests: [] }));
    expect(savedOf(panel)).toEqual(kept);
    expect([panel.stateRules(), panel.one.getAttribute('style')]).toEqual([[], null]);
    await panel.click('확정');
    expect(savedOf(panel)).toEqual(kept);
    expectAccounted(text, result.shown, result.notices, result.saved);
  });
});

/** 구절마다 저장됐거나 안내했고, 보인 만큼 저장했다. */
function expectAccounted(
  text: string,
  shown: number,
  notices: string,
  saved: ReturnType<typeof savedOf>,
): void {
  for (const clause of text.split(', ')) {
    expect(isSaved(clause, saved) || notices.includes(clause), `${clause} | ${notices}`).toBe(true);
  }
  if (!isLayout(text)) {
    expect(saved.flatMap(({ changes }) => Object.keys(changes))).toHaveLength(shown);
  }
}
