import { PICK_STATE_REASONS, type PickStateReason } from '../types';
import { isInteger } from '../../is-record';

export type ParseResult<T> = { readonly ok: true; readonly value: T } | { readonly ok: false };

export const ok = <T>(value: T): ParseResult<T> => ({ ok: true, value });
export const fail = <T>(): ParseResult<T> => ({ ok: false });

export const isOptionalInteger = (value: unknown): value is number | undefined =>
  value === undefined || isInteger(value);

export const isPickStateReason = (value: unknown): value is PickStateReason =>
  typeof value === 'string' && (PICK_STATE_REASONS as readonly string[]).includes(value);
