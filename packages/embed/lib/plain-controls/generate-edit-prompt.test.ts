import { describe, expect, it } from 'vitest';
import { testReactTarget } from '../testing/edit-item';
import { createBaseline } from '../diff/baseline';
import type { AuthoredDeclaration } from '../messages/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import { editPromptGroupsOf, editPromptOf, generateEditPrompt } from './generate-edit-prompt';

// AC-6 — §6.3 포맷 준수, 실제 CSS 속성명 포함, 결정성·후행 개행 없음.
// INT-20261211-002003 — 변경된 컨트롤만 나열(changedProperties)·자연어 스타일 변경 요청 블록.

const baselineOf = (...declarations: readonly (readonly [string, string])[]) =>
  createBaseline(
    declarations.map(([property, before]): AuthoredDeclaration => ({
      property,
      before,
      beforeComputed: before,
    })),
    [],
  );

const CARD_BASELINE = baselineOf(
  ['width', '430px'],
  ['padding', '38px'],
  ['border-radius', '20px'],
  ['box-shadow', SHADOW_VALUE_OF.strong],
  ['border', '1px solid rgb(0, 0, 0)'],
);

const CARD_CHANGED = {
  changedProperties: new Set(['width', 'padding', 'border-radius', 'box-shadow', 'border']),
} as const;

const NO_CHANGES = { changedProperties: new Set<string>() } as const;

const TARGET = {
  fileName: 'src/App.tsx',
  screenLabel: 'Login',
  componentName: 'LoginCard',
} as const;

const EXPECTED = [
  'src/App.tsx Login의 `LoginCard` 요소 스타일을 다음과 같이 조정해줘.',
  '',
  '■ 카드 — `LoginCard` (src/App.tsx)',
  '- 폭: `width: 430px`',
  '- 패딩: `padding: 38px`',
  '- 모서리: `border-radius: 20px`',
  `- 그림자: \`box-shadow: ${SHADOW_VALUE_OF.strong}\``,
  '- 테두리 표시: `border: 1px solid`',
  '',
  '■ 제약',
  '- 변경은 src/App.tsx 와 해당 화면의 스타일 파일 범위로 한정해줘.',
  '- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.',
  '- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.',
].join('\n');

describe('generateEditPrompt', () => {
  it('names the state and protects the default one only outside the default state', () => {
    const at = (pseudoState?: 'default' | 'hover' | 'focus' | 'active') =>
      editPromptOf(TARGET, CARD_BASELINE, undefined, {
        ...CARD_CHANGED,
        ...(pseudoState === undefined ? {} : { pseudoState }),
      });

    expect(at('default')).toBe(EXPECTED);
    for (const state of ['hover', 'focus', 'active'] as const) {
      expect(at(state)).toBe(
        `${EXPECTED.replace('요소 스타일을', `요소의 ${state} 상태 스타일을`)}\n- 기본 상태의 값은 바꾸지 말아줘.`,
      );
    }
  });

  it('formats the spec §6.3 blocks deterministically', () => {
    const prompt = editPromptOf(TARGET, CARD_BASELINE, undefined, CARD_CHANGED);

    expect(prompt).toBe(EXPECTED);
    expect(prompt).not.toMatch(/\n$/);
    expect(prompt).toContain('border-radius: 20px');
    expect(prompt).toContain(`box-shadow: ${SHADOW_VALUE_OF.strong}`);
    // 결정성 — 동일 입력 2회 호출 결과가 같다.
    expect(editPromptOf(TARGET, CARD_BASELINE, undefined, CARD_CHANGED)).toBe(prompt);
  });

  it('returns an empty string when no control is exposed', () => {
    expect(
      editPromptOf(TARGET, baselineOf(['display', 'flex']), undefined, {
        changedProperties: new Set(['display']),
      }),
    ).toBe('');
    expect(generateEditPrompt({ ...TARGET, groups: [] })).toBe('');
  });

  it('omits the file and falls back to the generic intro without a component name', () => {
    const prompt = editPromptOf(
      { fileName: null, screenLabel: null, componentName: null },
      CARD_BASELINE,
      undefined,
      CARD_CHANGED,
    );

    expect(prompt.startsWith('선택한 요소 스타일을 다음과 같이 조정해줘.\n\n')).toBe(true);
    expect(prompt).toContain('■ 카드 — 화면의 카드 컨테이너');
    expect(prompt).toContain(
      '- 변경은 선택 요소의 정의 파일과 해당 화면의 스타일 파일 범위로 한정해줘.',
    );
    expect(prompt).not.toContain('src/App.tsx');
  });

  it('truncates page-derived labels to 120 characters', () => {
    const longName = 'Z'.repeat(200);
    const prompt = editPromptOf(
      { fileName: null, screenLabel: null, componentName: longName },
      baselineOf(['padding', '12px']),
      undefined,
      { changedProperties: new Set(['padding']) },
    );
    const firstLine = prompt.split('\n')[0] ?? '';
    const name = firstLine.slice(firstLine.indexOf('`') + 1, firstLine.lastIndexOf('`'));

    expect(name).toHaveLength(120);
    expect(name.endsWith('…')).toBe(true);
  });

  it('writes edited values and keeps one line per CSS property', () => {
    const prompt = editPromptOf(
      TARGET,
      baselineOf(['padding', '38px'], ['border-radius', '20px']),
      {
        padding: '45',
      },
      { changedProperties: new Set(['padding']) },
    );

    expect(prompt).toContain('- 패딩: `padding: 45px`');
    // 미변경 border-radius 는 나열하지 않는다(변경분 한정).
    expect(prompt).not.toContain('border-radius');
    expect(prompt).not.toContain('width:');
  });

  it('lists the accent color as its authored hex with the real property name', () => {
    const prompt = editPromptOf(TARGET, baselineOf(['background-color', '#8C48E5']), undefined, {
      changedProperties: new Set(['background-color']),
    });

    expect(prompt).toContain('■ 버튼·링크 — `LoginCard` (src/App.tsx)');
    expect(prompt).toContain('- 강조색: `background-color: #8C48E5`');
  });

  it('deduplicates border-radius across card·field·action groups', () => {
    const groups = editPromptGroupsOf(CARD_BASELINE, undefined, CARD_CHANGED.changedProperties);
    expect(groups.map((group) => group.group)).toEqual(['card']);
    expect(groups[0]?.lines.map((line) => line.property)).toEqual([
      'width',
      'padding',
      'border-radius',
      'box-shadow',
      'border',
    ]);
  });

  it('lists only changed controls and omits unchanged current values (AC-3)', () => {
    const baseline = baselineOf(
      ['padding', '38px'],
      ['margin-bottom', '0px'],
      ['margin-top', '0px'],
    );

    expect(editPromptOf(TARGET, CARD_BASELINE, undefined, NO_CHANGES)).toBe('');
    expect(editPromptGroupsOf(CARD_BASELINE, undefined, NO_CHANGES.changedProperties)).toEqual([]);

    const prompt = editPromptOf(
      TARGET,
      baseline,
      { padding: '45' },
      { changedProperties: new Set(['padding']) },
    );
    expect(prompt).toContain('- 패딩: `padding: 45px`');
    expect(prompt).not.toContain('margin-bottom');
    expect(prompt).not.toContain('margin-top');
    expect(prompt).not.toContain('■ 필드');
    expect(prompt).not.toContain('■ 버튼·링크');
  });

  it('renders the style request alone when nothing changed (AC-1)', () => {
    const prompt = editPromptOf(
      { fileName: 'src/App.tsx', screenLabel: null, componentName: 'LoginCard' },
      CARD_BASELINE,
      undefined,
      { ...NO_CHANGES, styleRequest: '배경색 토마토로' },
    );

    expect(prompt).toBe(
      [
        'src/App.tsx의 `LoginCard` 요소 스타일을 다음과 같이 조정해줘.',
        '',
        '■ 스타일 변경 요청(자연어)',
        '- 배경색 토마토로',
        '',
        '■ 제약',
        '- 변경은 src/App.tsx 와 해당 화면의 스타일 파일 범위로 한정해줘.',
        '- 공용 컴포넌트·전역 테마 토큰 계약을 바꿔야 하면 영향 범위(다른 화면 동작)를 먼저 설명하고 승인을 받아줘.',
        '- 기존 동작과 위에 적지 않은 다른 속성 값은 그대로 유지해줘.',
        '- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.',
      ].join('\n'),
    );
  });

  it('orders intro → request → groups → constraints with mixed input (AC-2)', () => {
    const prompt = editPromptOf(
      TARGET,
      baselineOf(['padding', '38px']),
      { padding: '45' },
      {
        changedProperties: new Set(['padding']),
        styleRequest: '배경색 토마토로\n\n  글자색 흰색  ',
      },
    );
    const blocks = prompt.split('\n\n');

    expect(blocks).toHaveLength(4);
    expect(blocks[0]).toBe('src/App.tsx Login의 `LoginCard` 요소 스타일을 다음과 같이 조정해줘.');
    expect(blocks[1]).toBe('■ 스타일 변경 요청(자연어)\n- 배경색 토마토로\n- 글자색 흰색');
    expect(blocks[2]).toBe('■ 카드 — `LoginCard` (src/App.tsx)\n- 패딩: `padding: 45px`');
    expect(blocks[3]?.startsWith('■ 제약\n')).toBe(true);
    expect(blocks[3]?.split('\n').at(-1)).toBe(
      '- 스타일 변경 요청은 선택 요소의 CSS 스타일 변경으로만 해석해줘.',
    );
  });

  it('ignores blank or null style requests (AC-4)', () => {
    for (const styleRequest of ['   ', null, undefined, '\n \n']) {
      expect(editPromptOf(TARGET, CARD_BASELINE, undefined, { ...NO_CHANGES, styleRequest })).toBe(
        '',
      );
      const prompt = editPromptOf(
        TARGET,
        baselineOf(['padding', '38px']),
        { padding: '45' },
        { changedProperties: new Set(['padding']), styleRequest },
      );
      expect(prompt).not.toContain('■ 스타일 변경 요청(자연어)');
      expect(prompt).not.toContain('스타일 변경 요청은 선택 요소의');
    }
  });

  it('drops reverted controls once they leave the changed set (AC-5)', () => {
    const baseline = baselineOf(['padding', '38px']);
    const edited = editPromptOf(
      TARGET,
      baseline,
      { padding: '45' },
      { changedProperties: new Set(['padding']) },
    );
    expect(edited).toContain('padding: 45px');

    // 원복 — collectChanges 가 changes 에서 제외하면 changedProperties 도 비고 라인이 사라진다.
    expect(editPromptOf(TARGET, baseline, { padding: '38' }, NO_CHANGES)).toBe('');
  });

  it('keeps long style requests untruncated and deterministic (AC-6)', () => {
    const longRequest = '가'.repeat(250);
    const extra = { ...NO_CHANGES, styleRequest: longRequest };
    const prompt = editPromptOf(TARGET, CARD_BASELINE, undefined, extra);

    expect(prompt).toContain(`- ${longRequest}`);
    expect(prompt).not.toContain('…');
    expect(prompt).not.toMatch(/\n$/);
    expect(editPromptOf(TARGET, CARD_BASELINE, undefined, extra)).toBe(prompt);
  });
  it('describes the reference element even when no control matches (INT-20261225-011037)', () => {
    const copied = {
      reference: {
        location: { file: 'src/Ref.tsx', line: 7, column: 3, source: 'debugSource' as const },
        componentName: 'RefButton',
        classTokens: ['btn', 'btn-primary'],
        selector: '#ref',
        groups: ['spacing' as const],
        tokens: [{ property: 'padding-top', token: 'var(--gap)' }],
        previewed: false,
      },
      changes: [{ property: 'padding-top', before: null, beforeComputed: '', after: '8px' }],
    };
    const promptOf = (overrides: Partial<typeof copied.reference> = {}): string =>
      editPromptOf(TARGET, baselineOf(), undefined, {
        ...NO_CHANGES,
        copied: { ...copied, reference: { ...copied.reference, ...overrides } },
      });
    const prompt = promptOf();
    for (const text of [
      '`RefButton` (src/Ref.tsx:7:3)',
      '`padding-top: 8px`',
      'btn btn-primary',
      'var(--gap)',
      '기준 요소는 바꾸지 말아줘',
    ]) {
      expect(prompt).toContain(text);
    }
    expect(prompt).not.toContain('미리보기 값');
    expect(promptOf({ previewed: true })).toContain('미리보기 값');
    const unresolved = { ...copied.reference.location, source: 'unresolved' as const };
    expect(promptOf({ location: unresolved } as never)).toContain('`RefButton` (#ref)');
  });
});

describe('화면 크기·위치 요청 (INT-20261225-011034 FR-19)', () => {
  it('조건·대상·뜻을 적고 요청이 없으면 쓰지 않는다', () => {
    const input = {
      fileName: null,
      screenLabel: null,
      componentName: null,
      groups: [],
      styleRequest: '모바일에서는 세로로, 위에 고정해줘',
    };
    expect(generateEditPrompt(input)).not.toContain('화면 크기·위치');
    const prompt = generateEditPrompt({
      ...input,
      structured: [
        {
          kind: 'responsive',
          target: 'parent',
          viewport: { device: 'mobile' },
          declarations: [{ property: 'flex-direction', value: 'column' }],
          text: '모바일에서는 세로로',
        },
        { kind: 'pin-scroll', declarations: [], text: '위에 고정해줘' },
      ],
      structuredParent: { reactTarget: testReactTarget, affectedCount: 2 },
    });
    expect(prompt).toContain(
      '- 모바일 화면에서만 부모 요소(/repo/src/App.tsx:12:5)의 `flex-direction: column` ("모바일에서는 세로로")',
    );
    expect(prompt).toContain('- 스크롤 영역 안에서 위에 고정되게 해줘 ("위에 고정해줘")');
    expect(prompt).toContain('조건 밖의 화면은 바꾸지 말아줘');
  });
});
