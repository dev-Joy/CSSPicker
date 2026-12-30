import { z } from 'zod';
import { MAX_TEXT_CHANGE_AFTER_LENGTH, MAX_TEXT_CHANGE_BEFORE_LENGTH } from '../constants.js';

// spec §6.1.20 — \t(U+0009)·\n(U+000A)만 허용하고 \r(U+000D) 포함 나머지 C0/DEL 제어문자는 거부한다.
// oxlint-disable-next-line no-control-regex -- 제어문자 거부가 목적(spec §6.1.20)
const FORBIDDEN_TEXT_CONTROL_RE = /[\u0000-\u0008\u000b-\u001f\u007f]/;

const hasNoForbiddenControl = (value: string): boolean => !FORBIDDEN_TEXT_CONTROL_RE.test(value);

export const TEXT_CHANGE_ORIGINS = ['list-data', 'unknown'] as const;
export const TextChangeOriginSchema = z.enum(TEXT_CHANGE_ORIGINS);

export const TextChangeSchema = z
  .object({
    before: z
      .string()
      .min(1)
      .max(MAX_TEXT_CHANGE_BEFORE_LENGTH)
      .refine(hasNoForbiddenControl, {
        message: 'textChange.before must not contain control characters',
      }),
    after: z
      .string()
      .min(1)
      .max(MAX_TEXT_CHANGE_AFTER_LENGTH)
      .refine(hasNoForbiddenControl, {
        message: 'textChange.after must not contain control characters',
      })
      .refine((value) => value.trim().length > 0, {
        message: 'textChange.after must not be blank',
      }),
    origin: TextChangeOriginSchema,
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.before === value.after) {
      ctx.addIssue({
        code: 'custom',
        path: ['after'],
        message: 'textChange.after must differ from textChange.before',
      });
    }
  });

export type TextChangeOrigin = z.infer<typeof TextChangeOriginSchema>;
export type TextChange = z.infer<typeof TextChangeSchema>;
