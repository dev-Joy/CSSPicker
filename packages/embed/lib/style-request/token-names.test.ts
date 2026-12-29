import type { CssVariableEntry } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { MAX_CSS_VARIABLES } from '../main-world/css-variables';
import { HSL_NUMBERS, resolveTokenName, tokenHintFor, tokenNameOf } from './token-names';

// INT-20261225-011039 — 말한 색 이름을 화면의 CSS 변수와 맞춘다.

const variablesOf = (...names: readonly string[]): CssVariableEntry[] =>
  names.map((name) => ({ name, value: 'red', scope: 'root' }));

const fill = (count: number): CssVariableEntry[] =>
  variablesOf(...Array.from({ length: count }, (_, index) => `--v-${index}`));

const ALL = variablesOf(
  ...'primary main secondary accent brand danger error destructive success warning foreground text background bg border muted radius'
    .split(' ')
    .map((name) => `--${name}`),
);

describe('resolveTokenName (INT-20261225-011039)', () => {
  it.each([
    ['메인', ['--primary', '--main']],
    ['주요', ['--primary', '--main']],
    ['주 색', ['--primary', '--main']],
    ['주색상', ['--primary', '--main']],
    ['보조', ['--secondary']],
    ['강조', ['--accent']],
    ['포인트 컬러', ['--accent']],
    ['브랜드색', ['--brand']],
    ['위험', ['--danger', '--error', '--destructive']],
    ['에러', ['--danger', '--error', '--destructive']],
    ['오류', ['--danger', '--error', '--destructive']],
    ['성공', ['--success']],
    ['경고 색깔', ['--warning']],
    ['기본 글자색', ['--foreground', '--text']],
    ['본문 글자', ['--foreground', '--text']],
    ['기본 배경색', ['--background', '--bg']],
    ['기본 테두리', ['--border']],
    ['흐린 색', ['--muted']],
    ['primary', ['--primary']],
    ['Primary 색', ['--primary']],
    ['--primary', ['--primary']],
    ['var(--primary)', ['--primary']],
    ['radius', ['--radius']],
  ])('%s', (value, names) => {
    expect(resolveTokenName(value, ALL)).toEqual({ kind: 'matched', names });
  });

  it('--color- 이름도 찾고 이름이 겹치면 하나로 본다', () => {
    const variables = variablesOf('--primary', '--color-primary', '--primary');
    expect(resolveTokenName('메인 색', variables)).toEqual({
      kind: 'matched',
      names: ['--primary', '--color-primary'],
    });
    expect(resolveTokenName('--primary', variables)).toEqual({
      kind: 'matched',
      names: ['--primary'],
    });
  });

  it('이름의 일부만 같으면 쓰지 않는다', () => {
    const variables = variablesOf('--primary-hover', '--my-primary');
    expect(resolveTokenName('메인 색', variables).kind).toBe('not-found');
    expect(resolveTokenName('primary', variables).kind).toBe('not-found');
  });

  it.each(['주', 'gorgeous', '예쁜 색', '색', '', 'constructor', 'primary secondary'])(
    '%s: 토큰 이름이 아니다',
    (value) => {
      expect(resolveTokenName(value, ALL)).toEqual({ kind: 'none' });
    },
  );

  it('말한 이름을 못 찾으면 not-found 다', () => {
    expect(resolveTokenName('메인 색', [])).toEqual({ kind: 'not-found', spoken: '메인 색' });
    expect(resolveTokenName('--nope', ALL).kind).toBe('not-found');
    expect(resolveTokenName('var(--nope)', ALL).kind).toBe('not-found');
  });

  it.each(['primary', 'Main 색', 'secondary', 'brand', 'destructive', 'bg', 'text'])(
    '%s: 표에 있는 영어 이름은 못 찾으면 not-found 다',
    (value) => {
      for (const variables of [[], fill(1), fill(MAX_CSS_VARIABLES)]) {
        expect(resolveTokenName(value, variables)).toEqual({ kind: 'not-found', spoken: value });
      }
    },
  );

  it('영어 이름은 적은 그대로 먼저 찾고 없으면 소문자로 찾는다', () => {
    const both = variablesOf('--brandBlue', '--brandblue');
    expect(resolveTokenName('brandBlue', both)).toEqual({
      kind: 'matched',
      names: ['--brandBlue'],
    });
    expect(resolveTokenName('brandBlue', both.slice(1))).toEqual({
      kind: 'matched',
      names: ['--brandblue'],
    });
    expect(resolveTokenName('brandBlue', []).kind).toBe('none');
  });

  it.each([
    ['222 47% 11%', true],
    ['222  47%\n 11%', true],
    ['222, 47%, 11%', true],
    ['222,47%,11%', true],
    ['222 47% 11% / 0.5', true],
    ['222 47% 11%/50%', true],
    ['222, 47%, 11%, 0.5', true],
    ['-10.5deg 47% 11%', true],
    ['222 47%', false],
    ['222, 47% 11%', false],
    ['222 47 11', false],
    ['222 47% 11% 0.5', false],
    ['222 47% 11% /', false],
  ])('HSL 숫자 %j: %s', (value, isMatch) => {
    expect(HSL_NUMBERS.test(value)).toBe(isMatch);
  });

  it('목록이 꽉 찼을 때만 직접 적은 var() 를 화면에서 확인하게 한다', () => {
    expect(resolveTokenName('var(--late)', fill(MAX_CSS_VARIABLES))).toEqual({
      kind: 'matched',
      names: ['--late'],
    });
    expect(resolveTokenName('var(--late)', fill(MAX_CSS_VARIABLES - 1)).kind).toBe('not-found');
    expect(resolveTokenName('메인 색', fill(MAX_CSS_VARIABLES)).kind).toBe('not-found');
  });

  it('대체값이나 이상한 이름은 읽지 않는다', () => {
    expect(resolveTokenName('var(--primary, red)', ALL).kind).toBe('none');
    expect(resolveTokenName('var(--primary', ALL).kind).toBe('none');
    expect(resolveTokenName('메인', variablesOf('--메인')).kind).toBe('not-found');
  });

  it('못 찾은 까닭에 맞게 안내한다', () => {
    expect(tokenHintFor('메인 색', fill(1))).toContain('메인 색에 맞는 변수를 찾지 못했어요');
    expect(tokenHintFor('메인 색', fill(63))).toContain('찾지 못했어요');
    expect(tokenHintFor('메인 색', fill(64))).toBe(
      '변수가 많아 일부만 확인했어요. var(--이름)으로 적어 보세요',
    );
    expect(tokenHintFor('메인 색', [])).toContain('이 화면에서 색 변수를 찾지 못했어요');
  });

  it.each([
    ['var(--a)', '--a'],
    ['hsl(var(--a-b))', '--a-b'],
    ['hsl(var(--a)', null],
    ['var(--a))', null],
    ['var(--a, red)', null],
    ['--a', null],
    ['red', null],
  ])('tokenNameOf(%s)', (value, name) => {
    expect(tokenNameOf(value)).toBe(name);
  });
});
