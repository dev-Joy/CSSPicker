import { z } from 'zod';
import {
  MAX_CHANGES_PER_ITEM,
  MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH,
  MAX_DOM_MOVE_SELECTOR_LENGTH,
  MAX_RAW_CSS_LENGTH,
  STYLE_REQUEST_MAX_LENGTH,
} from '../constants.js';
import { CssDeclarationDiffSchema } from './css-declaration-diff.js';
import { ReactTargetSchema } from './react-target.js';
import { SourceLocationSchema } from './source-location.js';

// spec §6.1.13 — INT-20261215-140844
export const DOM_MOVE_ACTIONS = ['reorder'] as const;
export const DomMoveActionSchema = z.enum(DOM_MOVE_ACTIONS);

export const DOM_MOVE_POSITIONS = ['before', 'after'] as const;
export const DomMovePositionSchema = z.enum(DOM_MOVE_POSITIONS);

export const DomMoveMutationSchema = z
  .object({
    kind: z.literal('dom_move'),
    action: DomMoveActionSchema,
    movedElementSource: SourceLocationSchema.nullable(),
    referenceElementSource: SourceLocationSchema.nullable(),
    newPosition: DomMovePositionSchema,
    parentSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    movedSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    referenceSelector: z.string().min(1).max(MAX_DOM_MOVE_SELECTOR_LENGTH),
    fromIndex: z.number().int().nonnegative(),
    toIndex: z.number().int().nonnegative(),
    movedReactTarget: ReactTargetSchema.optional(),
    referenceReactTarget: ReactTargetSchema.optional(),
    listKeyHint: z.string().min(1).max(MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH).optional(),
  })
  .strict();

export const StyleMutationSchema = z.object({
  kind: z.literal('style'),
  changes: z.array(CssDeclarationDiffSchema).max(MAX_CHANGES_PER_ITEM),
  rawCss: z.string().max(MAX_RAW_CSS_LENGTH).optional(),
  styleRequest: z.string().max(STYLE_REQUEST_MAX_LENGTH).optional(),
});

export const ChangeMutationSchema = z.discriminatedUnion('kind', [
  StyleMutationSchema,
  DomMoveMutationSchema,
]);

export type DomMoveAction = (typeof DOM_MOVE_ACTIONS)[number];
export type DomMovePosition = (typeof DOM_MOVE_POSITIONS)[number];
export type DomMoveMutation = z.infer<typeof DomMoveMutationSchema>;
export type StyleMutation = z.infer<typeof StyleMutationSchema>;
export type ChangeMutation = z.infer<typeof ChangeMutationSchema>;
