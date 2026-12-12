import { z } from 'zod';

// spec §6.1.12 — 스타일 결정 props(allowlist). 데이터 전용(D-05).
export const STYLE_PROPS_ALLOWED_KEYS = ['variant', 'size', 'sx'] as const;
export type StylePropsAllowedKey = (typeof STYLE_PROPS_ALLOWED_KEYS)[number];

export const STYLE_PROPS_LIMITS = {
  componentName: 128,
  stringValue: 128,
  sxMaxBytes: 4_096,
  sxMaxDepth: 4,
} as const;

/** 깊이: 원시=0, 배열·객체=1+max(자식). limit+1 도달 시 즉시 반환(순환 안전). */
const sxDepthOf = (value: unknown, limit: number): number => {
  if (value === null || typeof value !== 'object') return 0;
  if (limit <= 0) return 1;
  let deepest = 0;
  const children: readonly unknown[] = Array.isArray(value) ? value : Object.values(value);
  for (const child of children) {
    const depth = sxDepthOf(child, limit - 1);
    if (depth > deepest) deepest = depth;
    if (deepest >= limit) break;
  }
  return 1 + deepest;
};

/** sx 깊이 ≤ 4 && JSON.stringify UTF-8 바이트 ≤ 4_096 이면 true. stringify 예외(순환 등)는 false. */
export const isStyleSxWithinLimits = (value: unknown): boolean => {
  if (sxDepthOf(value, STYLE_PROPS_LIMITS.sxMaxDepth) > STYLE_PROPS_LIMITS.sxMaxDepth) return false;
  let serialized: string | undefined;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return false;
  }
  if (serialized === undefined) return false;
  return new TextEncoder().encode(serialized).length <= STYLE_PROPS_LIMITS.sxMaxBytes;
};

export const StylePropsSchema = z
  .object({
    componentName: z.string().max(STYLE_PROPS_LIMITS.componentName), // props를 읽은 컴포넌트 표시명(componentNameOf)
    variant: z.string().max(STYLE_PROPS_LIMITS.stringValue).optional(),
    size: z.string().max(STYLE_PROPS_LIMITS.stringValue).optional(),
    // 깊이·직렬화 바이트 상한(순환 거부 포함)을 z.json() 재귀 파싱 이전에 검사(깊은 중첩 스택 오버플로 방지)
    sx: z
      .unknown()
      .superRefine((sx, ctx) => {
        if (!isStyleSxWithinLimits(sx)) {
          ctx.addIssue({
            code: 'custom',
            message: `sx must be within depth ${STYLE_PROPS_LIMITS.sxMaxDepth} and ${STYLE_PROPS_LIMITS.sxMaxBytes} UTF-8 bytes`,
          });
        }
      })
      .pipe(z.json())
      .optional(),
  })
  .superRefine((value, ctx) => {
    if (value.variant === undefined && value.size === undefined && value.sx === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: [],
        message: 'at least one of variant, size, sx must be present',
      });
    }
  });

export type StyleProps = z.infer<typeof StylePropsSchema>;
