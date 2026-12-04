import type { CssDeclarationDiff, CssVariableEntry } from '@csspicker/shared';

// FR-11 — 편집 `after` 가 기존 `:root` 토큰 값과 일치할 때만 토큰 유지 힌트를 만든다.
// 값이 다른 변수를 무조건 나열하지 않는다(토큰 오염 방지).

export const tokenHintOf = (
  changes: readonly CssDeclarationDiff[],
  variables: readonly CssVariableEntry[],
): string[] => {
  if (changes.length === 0 || variables.length === 0) {
    return [];
  }
  const nameByValue = new Map<string, string>();
  for (const variable of variables) {
    const value = variable.value.trim();
    if (value.length > 0 && !nameByValue.has(value)) {
      nameByValue.set(value, variable.name);
    }
  }
  const hints = new Set<string>();
  for (const change of changes) {
    const name = nameByValue.get(change.after.trim());
    if (name !== undefined) {
      hints.add(`var(${name})`);
    }
  }
  return [...hints];
};
