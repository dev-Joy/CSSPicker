import { z } from 'zod';
import { MAX_STRUCTURED_REQUEST_DECLARATIONS, STYLE_REQUEST_MAX_LENGTH } from '../constants.js';
import { validateSafePreviewDeclaration } from '../css-safety.js';
import { ParentChangeSchema } from './parent-change.js';
import { PreviewDeclarationSchema } from './preview.js';
import type { PseudoState } from './style-context.js';

// spec §6.1.19 — INT-20261225-011034 조건·위치 요청
export const STRUCTURED_REQUEST_KINDS = [
  'responsive',
  'pin-viewport',
  'pin-scroll',
  'raise-above',
  'check-clipping',
  'keep-on-hover',
] as const;
export const STRUCTURED_REQUEST_DEVICES = ['mobile', 'tablet', 'desktop'] as const;

export const StructuredRequestSchema = z.object({
  kind: z.enum(STRUCTURED_REQUEST_KINDS),
  target: z.enum(['self', 'parent']).optional(), // 없으면 self
  viewport: z
    .object({
      device: z.enum(STRUCTURED_REQUEST_DEVICES).optional(),
      minWidth: z.number().int().min(0).optional(),
      maxWidth: z.number().int().min(0).optional(),
    })
    .refine((value) => Object.values(value).some((bound) => bound !== undefined), {
      message: 'viewport needs device, minWidth or maxWidth',
    })
    .optional(),
  declarations: z
    .array(
      PreviewDeclarationSchema.refine(
        ({ property, value }) => validateSafePreviewDeclaration(property, value).ok,
        { message: 'declaration is not safe' },
      ),
    )
    .max(MAX_STRUCTURED_REQUEST_DECLARATIONS),
  text: z.string().max(STYLE_REQUEST_MAX_LENGTH), // 해당 구절 원문(참고용)
});

/** 대상이 부모인 요청의 부모 위치. `parentChange` 와 함께 있으면 둘은 같은 부모다. */
export const StructuredParentSchema = ParentChangeSchema.omit({ changes: true });

/** Draft 입력용 — 클라이언트가 보낸 검증 값을 버린다. */
export const StructuredParentInputSchema = StructuredParentSchema.omit({ verification: true });

/** 짝 규칙 — 저장·Draft·MCP view 공용 refine. */
export const refineStructuredRequests = (
  value: {
    structuredRequests?: readonly StructuredRequest[] | undefined;
    structuredParent?: unknown;
    styleContext: { pseudoState?: PseudoState | undefined };
  },
  ctx: z.RefinementCtx,
): void => {
  const requests = value.structuredRequests ?? [];
  const fail = (path: (string | number)[], message: string): void =>
    ctx.addIssue({ code: 'custom', path, message });
  requests.forEach(({ kind, target, viewport }, index) => {
    if ((kind === 'responsive') !== (viewport !== undefined)) {
      fail(
        ['structuredRequests', index, 'viewport'],
        "viewport must be present if and only if kind === 'responsive'",
      );
    }
    if (target === 'parent' && kind !== 'responsive') {
      fail(
        ['structuredRequests', index, 'target'],
        "target 'parent' is only allowed when kind === 'responsive'",
      );
    }
  });
  const needsParent = requests.some(({ target }) => target === 'parent');
  if (needsParent !== (value.structuredParent !== undefined)) {
    fail(
      ['structuredParent'],
      "structuredParent must be present if and only if a request has target 'parent'",
    );
  }
  if (needsParent && (value.styleContext.pseudoState ?? 'default') !== 'default') {
    fail(['structuredRequests'], "target 'parent' requires the default pseudoState");
  }
};

export type StructuredRequest = z.infer<typeof StructuredRequestSchema>;
export type StructuredRequestKind = StructuredRequest['kind'];
export type StructuredParent = z.infer<typeof StructuredParentSchema>;
export type StructuredParentInput = z.infer<typeof StructuredParentInputSchema>;
