import { describe, expect, it } from 'vitest';
import { HSL_NUMBERS, tokenNameOf } from './token-names';

describe('token-names minimal utils', () => {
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
  ])('HSL_NUMBERS %j: %s', (value, isMatch) => {
    expect(HSL_NUMBERS.test(value)).toBe(isMatch);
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
