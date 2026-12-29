import { describe, expect, it } from 'vitest';
import { dependsOnElement } from './token-color';

// INT-20261225-011039 FR-6 — canvas 로 바꿔도 화면과 같은 색만 요소에서 읽지 않는다.

describe('dependsOnElement', () => {
  it.each([
    ['#c81', false],
    ['#c81e28', false],
    ['rgb(200, 30, 40)', false],
    ['rgba(200, 30, 40, 0.1)', false],
    ['hsl(222 47% 11% / 0.5)', false],
    ['oklch(0.6 0.2 25 / 10%)', false],
    ['#c81a', true],
    ['#c81e281a', true],
    ['transparent', true],
    ['currentColor', true],
    ['CanvasText', true],
    ['light-dark(#fff, #000)', true],
    ['color-mix(in srgb, red 10%, transparent)', true],
  ])('%s: %s', (color, depends) => {
    expect(dependsOnElement(color)).toBe(depends);
  });
});
