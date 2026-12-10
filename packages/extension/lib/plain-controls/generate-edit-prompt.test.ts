import { describe, expect, it } from 'vitest';
import { createBaseline } from '../diff/baseline';
import type { AuthoredDeclaration } from '../messages/types';
import { SHADOW_VALUE_OF } from '../playground/catalog';
import { editPromptGroupsOf, editPromptOf, generateEditPrompt } from './generate-edit-prompt';

// AC-6 — §6.3 포맷 준수, 실제 CSS 속성명 포함, 결정성·후행 개행 없음.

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
  it('formats the spec §6.3 blocks deterministically', () => {
    const prompt = editPromptOf(TARGET, CARD_BASELINE);

    expect(prompt).toBe(EXPECTED);
    expect(prompt).not.toMatch(/\n$/);
    expect(prompt).toContain('border-radius: 20px');
    expect(prompt).toContain(`box-shadow: ${SHADOW_VALUE_OF.strong}`);
    // 결정성 — 동일 입력 2회 호출 결과가 같다.
    expect(editPromptOf(TARGET, CARD_BASELINE)).toBe(prompt);
  });

  it('returns an empty string when no control is exposed', () => {
    expect(editPromptOf(TARGET, baselineOf(['display', 'flex']))).toBe('');
    expect(generateEditPrompt({ ...TARGET, groups: [] })).toBe('');
  });

  it('omits the file and falls back to the generic intro without a component name', () => {
    const prompt = editPromptOf(
      { fileName: null, screenLabel: null, componentName: null },
      CARD_BASELINE,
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
    );

    expect(prompt).toContain('- 패딩: `padding: 45px`');
    expect(prompt.match(/border-radius/g)).toHaveLength(1);
    expect(prompt).not.toContain('width:');
  });

  it('lists the accent color as its authored hex with the real property name', () => {
    const prompt = editPromptOf(TARGET, baselineOf(['background-color', '#8C48E5']));

    expect(prompt).toContain('■ 버튼·링크 — `LoginCard` (src/App.tsx)');
    expect(prompt).toContain('- 강조색: `background-color: #8C48E5`');
  });

  it('deduplicates border-radius across card·field·action groups', () => {
    const groups = editPromptGroupsOf(CARD_BASELINE);
    expect(groups.map((group) => group.group)).toEqual(['card']);
    expect(groups[0]?.lines.map((line) => line.property)).toEqual([
      'width',
      'padding',
      'border-radius',
      'box-shadow',
      'border',
    ]);
  });
});
