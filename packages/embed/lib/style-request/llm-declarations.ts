import { validateStylePreviewDeclaration } from '@csspicker/shared';

// INT-20261224-123630 FR-15·FR-16 — LLM 선언 정리. 훅(확정 저장)과 인라인 적용이 같은 규칙을 써서
// "적용된 것 = 저장된 것"을 맞춘다.

export type StyleDeclarationLike = {
  readonly property: string;
  readonly value: string;
};

export type SanitizedLlmDeclarations = {
  readonly declarations: readonly StyleDeclarationLike[];
  readonly droppedCount: number;
};

/** 안전 규칙을 어기거나 브라우저가 모르는 선언만 버린다. 같은 속성은 마지막 값을 쓴다. */
export const sanitizeLlmDeclarations = (
  declarations: readonly StyleDeclarationLike[],
): SanitizedLlmDeclarations => {
  const kept = new Map<string, string>();
  let droppedCount = 0;
  for (const declaration of declarations) {
    const result = validateStylePreviewDeclaration(declaration.property, declaration.value);
    if (!result.ok) {
      droppedCount += 1;
      continue;
    }
    kept.delete(result.property);
    kept.set(result.property, result.value);
  }
  return {
    declarations: Array.from(kept, ([property, value]) => ({ property, value })),
    droppedCount,
  };
};

/**
 * 로컬 선언이 덮는 LLM 선언을 제거한다. 확정한 `edits` 와 전송되는 변경에
 * 로컬 값에 가려질 선언을 남기지 않는다(AC-12).
 */
export const withoutLocallyCovered = <T extends StyleDeclarationLike>(
  llm: readonly T[],
  local: readonly StyleDeclarationLike[],
): readonly T[] =>
  llm.filter(
    ({ property }) =>
      !local.some(
        (entry) =>
          property === entry.property ||
          (entry.property === 'gap' && property.endsWith('-gap')) ||
          (property.startsWith(`${entry.property}-`) &&
            // `flex` 는 자식의 속성이고 뒤의 둘은 상자의 속성이다.
            !/^(?:border-radius|flex-direction|flex-wrap)$/.test(property)),
      ),
  );
