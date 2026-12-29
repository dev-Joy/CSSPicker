// INT-20261229-215442 — 색 토큰 값 판별 최소 유틸.

/** 색 변수가 `221 83% 53%`·`221, 83%, 53%` 처럼 숫자만 담긴 값인지. `hsl()` 로 감싸야 색이 된다. */
export const HSL_NUMBERS =
  /^-?[\d.]+(?:deg)?(?:\s+[\d.]+%\s+[\d.]+%(?:\s*\/\s*[\d.]+%?)?|(?:\s*,\s*[\d.]+%){2}(?:\s*,\s*[\d.]+%?)?)$/;

/** `var(--x)`·`hsl(var(--x))` 의 변수 이름. 다른 값이면 null. */
export const tokenNameOf = (value: string): string | null => {
  const match = /^(?:hsl\(var\((--[\w-]+)\)\)|var\((--[\w-]+)\))$/.exec(value);
  return match?.[1] ?? match?.[2] ?? null;
};
