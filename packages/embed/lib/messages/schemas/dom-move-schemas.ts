import {
  DomMoveMutationSchema,
  MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH,
  MAX_PENDING_QUEUE_SIZE,
  ReactTargetSchema,
  SourceLocationSchema,
} from '@csspicker/shared';
import type {
  DomMoveClearHistoryPayload,
  DomMoveCommittedPayload,
  DomMoveHistoryUpdatedPayload,
  DomMoveModeSetPayload,
  DomMoveModeStatePayload,
  DomMoveRedoPayload,
  DomMoveResolveRequestPayload,
  DomMoveResolveResultPayload,
  DomMoveRevertItemPayload,
  DomMoveUndoPayload,
} from '../types';
import { isInteger, isNonEmptyString, isRecord } from '../../is-record';
import { fail, isOptionalInteger, isPickStateReason, ok, type ParseResult } from './parse-result';

export const parseDomMoveModeSet = (value: unknown): ParseResult<DomMoveModeSetPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId']) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  return ok({ tabId: value['tabId'], enabled: value['enabled'] });
};

export const parseDomMoveModeState = (value: unknown): ParseResult<DomMoveModeStatePayload> => {
  if (!isRecord(value) || typeof value['enabled'] !== 'boolean') {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const reason = value['reason'];
  if (reason !== undefined && !isPickStateReason(reason)) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    enabled: value['enabled'],
    ...(reason === undefined ? {} : { reason }),
  });
};

export const parseDomMoveUndo = (value: unknown): ParseResult<DomMoveUndoPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const entryId = value['entryId'];
  if (entryId !== undefined && !isNonEmptyString(entryId)) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof entryId === 'string' ? { entryId } : {}),
  });
};

export const parseDomMoveRedo = (value: unknown): ParseResult<DomMoveRedoPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const entryId = value['entryId'];
  if (entryId !== undefined && !isNonEmptyString(entryId)) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof entryId === 'string' ? { entryId } : {}),
  });
};

export const parseDomMoveRevertItem = (value: unknown): ParseResult<DomMoveRevertItemPayload> =>
  isRecord(value) && isInteger(value['tabId']) && isNonEmptyString(value['moveId'])
    ? ok({ tabId: value['tabId'], moveId: value['moveId'] })
    : fail();

export const parseDomMoveClearHistory = (
  value: unknown,
): ParseResult<DomMoveClearHistoryPayload> => {
  if (!isRecord(value) || !isInteger(value['tabId'])) {
    return fail();
  }
  const revert = value['revert'];
  if (revert !== undefined && typeof revert !== 'boolean') {
    return fail();
  }
  const expectedMoveIds = value['expectedMoveIds'];
  if (
    expectedMoveIds !== undefined &&
    (!Array.isArray(expectedMoveIds) ||
      expectedMoveIds.length > MAX_PENDING_QUEUE_SIZE ||
      !expectedMoveIds.every(isNonEmptyString))
  ) {
    return fail();
  }
  const keepMoveIds = value['keepMoveIds'];
  if (
    keepMoveIds !== undefined &&
    (!Array.isArray(keepMoveIds) ||
      keepMoveIds.length > MAX_PENDING_QUEUE_SIZE ||
      !keepMoveIds.every(isNonEmptyString))
  ) {
    return fail();
  }
  return ok({
    tabId: value['tabId'],
    ...(typeof revert === 'boolean' ? { revert } : {}),
    ...(Array.isArray(expectedMoveIds) ? { expectedMoveIds: [...expectedMoveIds] } : {}),
    ...(Array.isArray(keepMoveIds) ? { keepMoveIds: [...keepMoveIds] } : {}),
  });
};

export const parseDomMoveCommitted = (value: unknown): ParseResult<DomMoveCommittedPayload> => {
  if (
    !isRecord(value) ||
    !isNonEmptyString(value['moveId']) ||
    typeof value['pageUrl'] !== 'string' ||
    typeof value['title'] !== 'string' ||
    !isRecord(value['historyCounts'])
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const undoCount = value['historyCounts']['undoCount'];
  const redoCount = value['historyCounts']['redoCount'];
  if (!isInteger(undoCount) || undoCount < 0 || !isInteger(redoCount) || redoCount < 0) {
    return fail();
  }
  const undone = value['undone'];
  if (undone !== undefined && typeof undone !== 'boolean') {
    return fail();
  }
  const mutation = DomMoveMutationSchema.safeParse(value['mutation']);
  if (!mutation.success) {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    moveId: value['moveId'],
    mutation: mutation.data,
    pageUrl: value['pageUrl'],
    title: value['title'],
    historyCounts: { undoCount, redoCount },
    ...(typeof undone === 'boolean' ? { undone } : {}),
  });
};

export const parseDomMoveHistoryUpdated = (
  value: unknown,
): ParseResult<DomMoveHistoryUpdatedPayload> => {
  if (
    !isRecord(value) ||
    !isInteger(value['undoCount']) ||
    value['undoCount'] < 0 ||
    !isInteger(value['redoCount']) ||
    value['redoCount'] < 0
  ) {
    return fail();
  }
  const tabId = value['tabId'];
  if (!isOptionalInteger(tabId)) {
    return fail();
  }
  const revertedMoveId = value['revertedMoveId'];
  if (revertedMoveId !== undefined && !isNonEmptyString(revertedMoveId)) {
    return fail();
  }
  const reappliedMoveId = value['reappliedMoveId'];
  if (reappliedMoveId !== undefined && !isNonEmptyString(reappliedMoveId)) {
    return fail();
  }
  const warning = value['warning'];
  if (warning !== undefined && typeof warning !== 'string') {
    return fail();
  }
  return ok({
    ...(isInteger(tabId) ? { tabId } : {}),
    undoCount: value['undoCount'],
    redoCount: value['redoCount'],
    ...(typeof revertedMoveId === 'string' ? { revertedMoveId } : {}),
    ...(typeof reappliedMoveId === 'string' ? { reappliedMoveId } : {}),
    ...(typeof warning === 'string' ? { warning } : {}),
  });
};

export const parseDomMoveResolveRequest = (
  value: unknown,
): ParseResult<DomMoveResolveRequestPayload> =>
  isRecord(value) && isNonEmptyString(value['moveId']) ? ok({ moveId: value['moveId'] }) : fail();

export const parseDomMoveResolveResult = (
  value: unknown,
): ParseResult<DomMoveResolveResultPayload> => {
  if (!isRecord(value) || !isNonEmptyString(value['moveId'])) {
    return fail();
  }
  let movedElementSource: DomMoveResolveResultPayload['movedElementSource'] = null;
  if (value['movedElementSource'] !== null) {
    const parsed = SourceLocationSchema.safeParse(value['movedElementSource']);
    if (!parsed.success) {
      return fail();
    }
    movedElementSource = parsed.data;
  }
  let referenceElementSource: DomMoveResolveResultPayload['referenceElementSource'] = null;
  if (value['referenceElementSource'] !== null) {
    const parsed = SourceLocationSchema.safeParse(value['referenceElementSource']);
    if (!parsed.success) {
      return fail();
    }
    referenceElementSource = parsed.data;
  }
  let movedReactTarget: DomMoveResolveResultPayload['movedReactTarget'];
  if (value['movedReactTarget'] !== undefined) {
    const parsed = ReactTargetSchema.safeParse(value['movedReactTarget']);
    if (!parsed.success) {
      return fail();
    }
    movedReactTarget = parsed.data;
  }
  let referenceReactTarget: DomMoveResolveResultPayload['referenceReactTarget'];
  if (value['referenceReactTarget'] !== undefined) {
    const parsed = ReactTargetSchema.safeParse(value['referenceReactTarget']);
    if (!parsed.success) {
      return fail();
    }
    referenceReactTarget = parsed.data;
  }
  const rawHint = value['listKeyHint'];
  if (
    rawHint !== undefined &&
    (typeof rawHint !== 'string' ||
      rawHint.length === 0 ||
      rawHint.length > MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH)
  ) {
    return fail();
  }
  return ok({
    moveId: value['moveId'],
    movedElementSource,
    referenceElementSource,
    ...(movedReactTarget === undefined ? {} : { movedReactTarget }),
    ...(referenceReactTarget === undefined ? {} : { referenceReactTarget }),
    ...(typeof rawHint === 'string' ? { listKeyHint: rawHint } : {}),
  });
};
