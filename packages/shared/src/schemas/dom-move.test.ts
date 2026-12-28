import { describe, expect, it } from 'vitest';
import {
  MAX_DOM_MOVE_HISTORY,
  MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH,
  MAX_DOM_MOVE_SELECTOR_LENGTH,
} from '../constants.js';
import {
  CLIENT_CHANGE_ID_B,
  sampleDiff,
  sampleDraftInput,
  samplePendingChange,
  sampleReactTarget,
} from '../testing/fixtures.js';
import {
  ChangeMutationSchema,
  DOM_MOVE_ACTIONS,
  DOM_MOVE_POSITIONS,
  DomMoveMutationSchema,
  type DomMoveMutation,
} from './dom-move.js';
import { PostChangesRequestSchema, PostChangesResponseSchema } from './http.js';
import {
  McpListPendingResultSchema,
  McpPendingChangeSchema,
  USER_DESIRED_VISUAL_RESULT_LABEL,
} from './mcp.js';
import {
  DomMovePendingChangeDraftInputSchema,
  DomMovePendingChangeSchema,
  PendingChangeDraftInputSchema,
  PendingChangeSchema,
  isDomMovePendingChange,
  isDomMovePendingChangeDraftInput,
  type DomMovePendingChange,
  type DomMovePendingChangeDraftInput,
} from './pending-change.js';

const sampleDomMoveMutation = (overrides: Partial<DomMoveMutation> = {}): DomMoveMutation => ({
  kind: 'dom_move',
  action: 'reorder',
  movedElementSource: {
    file: 'src/components/List.tsx',
    line: 14,
    column: 7,
    source: 'debugSource',
  },
  referenceElementSource: {
    file: 'src/components/List.tsx',
    line: 12,
    column: 7,
    source: 'debugSource',
  },
  newPosition: 'before',
  parentSelector: 'ul.todo-list',
  movedSelector: 'ul.todo-list > li:nth-of-type(3)',
  referenceSelector: 'ul.todo-list > li:nth-of-type(1)',
  fromIndex: 2,
  toIndex: 0,
  ...overrides,
});

const sampleDomMoveDraftInput = (
  overrides: Partial<DomMovePendingChangeDraftInput> = {},
): DomMovePendingChangeDraftInput => ({
  clientChangeId: CLIENT_CHANGE_ID_B,
  origin: 'http://127.0.0.1:5173',
  pageUrl: 'http://localhost:5173/list',
  tabId: 7,
  reactTarget: sampleReactTarget(),
  kind: 'dom_move',
  mutation: sampleDomMoveMutation(),
  ...overrides,
});

const sampleDomMovePendingChange = (
  overrides: Partial<DomMovePendingChange> = {},
): DomMovePendingChange => ({
  ...sampleDomMoveDraftInput(),
  id: 'd4e5f6a7-8b9c-4d0e-9f1a-2b3c4d5e6f70',
  createdAt: '2026-12-15T05:00:00.000Z',
  status: 'pending',
  ...overrides,
});

describe('DomMoveMutationSchema & ChangeMutationSchema (spec §6.1.13)', () => {
  it('exports dom_move constants and literal tuples', () => {
    expect(MAX_DOM_MOVE_SELECTOR_LENGTH).toBe(2_048);
    expect(MAX_DOM_MOVE_LIST_KEY_HINT_LENGTH).toBe(256);
    expect(MAX_DOM_MOVE_HISTORY).toBe(50);
    expect(DOM_MOVE_ACTIONS).toEqual(['reorder']);
    expect(DOM_MOVE_POSITIONS).toEqual(['before', 'after']);
  });

  it('keeps existing style-only PendingChange payloads 100% backward compatible', () => {
    const legacy = samplePendingChange();
    expect(PendingChangeSchema.safeParse(legacy).success).toBe(true);
    expect(PendingChangeSchema.safeParse({ ...legacy, kind: 'style' }).success).toBe(true);
    expect(PendingChangeDraftInputSchema.safeParse(sampleDraftInput()).success).toBe(true);
    expect(
      PendingChangeDraftInputSchema.safeParse({ ...sampleDraftInput(), kind: 'style' }).success,
    ).toBe(true);
  });

  it('rejects structuredRequests on dom_move (INT-20261225-011034)', () => {
    const request = { kind: 'pin-viewport', declarations: [], text: '위에 고정해줘' };
    expect(
      PendingChangeSchema.safeParse({
        ...sampleDomMovePendingChange(),
        structuredRequests: [request],
      }).success,
    ).toBe(false);
  });

  it('rejects styleReference on dom_move (INT-20261225-011037)', () => {
    const styleReference = {
      location: null,
      classTokens: [],
      groups: ['color'],
      tokens: [],
      previewed: false,
    };
    expect(
      PendingChangeSchema.safeParse({ ...sampleDomMovePendingChange(), styleReference }).success,
    ).toBe(false);
  });

  it('rejects parentChange on dom_move (INT-20261225-011031)', () => {
    const { reactTarget, changes } = samplePendingChange();
    const parentChange = { reactTarget, changes, affectedCount: 2 };
    expect(
      PendingChangeSchema.safeParse({ ...sampleDomMovePendingChange(), parentChange }).success,
    ).toBe(false);
  });

  it('accepts valid dom_move payloads including null sources, reactTargets, and listKeyHint', () => {
    const basic = sampleDomMovePendingChange();
    expect(PendingChangeSchema.safeParse(basic).success).toBe(true);
    expect(PendingChangeDraftInputSchema.safeParse(sampleDomMoveDraftInput()).success).toBe(true);

    const withNullAndHints = sampleDomMovePendingChange({
      note: '첫 번째 카드를 마지막으로 이동',
      mutation: sampleDomMoveMutation({
        movedElementSource: null,
        referenceElementSource: null,
        newPosition: 'after',
        fromIndex: 0,
        toIndex: 2,
        movedReactTarget: sampleReactTarget(),
        referenceReactTarget: sampleReactTarget(),
        listKeyHint: 'item-42',
      }),
    });
    expect(PendingChangeSchema.safeParse(withNullAndHints).success).toBe(true);

    expect(ChangeMutationSchema.safeParse(sampleDomMoveMutation()).success).toBe(true);
    expect(
      ChangeMutationSchema.safeParse({
        kind: 'style',
        changes: [sampleDiff()],
      }).success,
    ).toBe(true);
  });

  it('rejects invalid dom_move payloads (same index, reparent, HTML fields, skipReason mismatch)', () => {
    const sameIndex = DomMovePendingChangeSchema.safeParse(
      sampleDomMovePendingChange({
        mutation: sampleDomMoveMutation({ fromIndex: 1, toIndex: 1 }),
      }),
    );
    expect(sameIndex.success).toBe(false);
    expect(sameIndex.error?.issues[0]?.path).toEqual(['mutation', 'toIndex']);
    expect(sameIndex.error?.issues[0]?.message).toBe(
      'fromIndex and toIndex must differ for dom_move',
    );

    const sameIndexDraft = DomMovePendingChangeDraftInputSchema.safeParse(
      sampleDomMoveDraftInput({
        mutation: sampleDomMoveMutation({ fromIndex: 0, toIndex: 0 }),
      }),
    );
    expect(sameIndexDraft.success).toBe(false);

    expect(
      DomMoveMutationSchema.safeParse({
        ...sampleDomMoveMutation(),
        action: 'reparent',
      }).success,
    ).toBe(false);

    expect(
      DomMoveMutationSchema.safeParse({
        ...sampleDomMoveMutation(),
        outerHTML: '<li>hack</li>',
      }).success,
    ).toBe(false);

    expect(
      DomMoveMutationSchema.safeParse({
        ...sampleDomMoveMutation(),
        innerHTML: '<span>hack</span>',
      }).success,
    ).toBe(false);

    expect(
      PendingChangeSchema.safeParse({
        ...sampleDomMovePendingChange(),
        outerHTML: '<ul></ul>',
      }).success,
    ).toBe(false);

    expect(
      PendingChangeDraftInputSchema.safeParse({
        ...sampleDomMoveDraftInput(),
        innerHTML: '<li></li>',
      }).success,
    ).toBe(false);

    expect(
      PendingChangeSchema.safeParse(sampleDomMovePendingChange({ status: 'skipped' })).success,
    ).toBe(false);

    expect(
      PendingChangeSchema.safeParse(
        sampleDomMovePendingChange({ status: 'skipped', skipReason: 'ambiguous-list' }),
      ).success,
    ).toBe(true);

    expect(
      PendingChangeSchema.safeParse(
        sampleDomMovePendingChange({ status: 'pending', skipReason: 'unexpected' }),
      ).success,
    ).toBe(false);
  });

  it('validates mixed style + dom_move batches on HTTP and MCP schemas', () => {
    const postRequest = PostChangesRequestSchema.safeParse({
      items: [sampleDraftInput(), sampleDomMoveDraftInput()],
    });
    expect(postRequest.success).toBe(true);

    const postResponse = PostChangesResponseSchema.safeParse({
      changes: [samplePendingChange(), sampleDomMovePendingChange()],
    });
    expect(postResponse.success).toBe(true);

    const { styleRequest: _omitted, ...styleMcpBase } = samplePendingChange({ changes: [] });
    const styleMcpView = {
      ...styleMcpBase,
      userDesiredVisualResult: {
        label: USER_DESIRED_VISUAL_RESULT_LABEL,
        text: '패딩 넓혀줘',
      },
    };
    const domMoveMcpView = sampleDomMovePendingChange();

    expect(McpPendingChangeSchema.safeParse(styleMcpView).success).toBe(true);
    expect(McpPendingChangeSchema.safeParse(domMoveMcpView).success).toBe(true);
    expect(
      McpListPendingResultSchema.safeParse({
        changes: [styleMcpView, domMoveMcpView],
      }).success,
    ).toBe(true);
  });

  it('preserves sourcePathHints on dom_move draft and pending inputs (INT-20261217-182318)', () => {
    const hints = ['/mnt/c/Users/dev/app/src/List.tsx'];
    const parsedDraft = PendingChangeDraftInputSchema.parse(
      sampleDomMoveDraftInput({ sourcePathHints: hints }),
    );
    expect(parsedDraft.sourcePathHints).toEqual(hints);
    expect(
      isDomMovePendingChangeDraftInput(parsedDraft) ? parsedDraft.mutation.action : undefined,
    ).toBe('reorder');
    expect(
      PendingChangeSchema.parse(sampleDomMovePendingChange({ sourcePathHints: hints }))
        .sourcePathHints,
    ).toEqual(hints);
  });

  it('rejects sourcePathHints over the shared limit on dom_move inputs', () => {
    const tooMany = Array.from({ length: 17 }, (_, index) => `src/file-${index}.tsx`);
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDomMoveDraftInput({ sourcePathHints: tooMany }))
        .success,
    ).toBe(false);
  });

  it('narrows PendingChange and PendingChangeDraftInput via type guards', () => {
    const styleChange = PendingChangeSchema.parse(samplePendingChange());
    const domMoveChange = PendingChangeSchema.parse(sampleDomMovePendingChange());

    expect(isDomMovePendingChange(styleChange)).toBe(false);
    expect(isDomMovePendingChange(domMoveChange)).toBe(true);
    if (isDomMovePendingChange(domMoveChange)) {
      expect(domMoveChange.mutation.action).toBe('reorder');
      expect(domMoveChange.mutation.fromIndex).toBe(2);
      expect(domMoveChange.mutation.toIndex).toBe(0);
    }

    const styleDraft = PendingChangeDraftInputSchema.parse(sampleDraftInput());
    const domMoveDraft = PendingChangeDraftInputSchema.parse(sampleDomMoveDraftInput());

    expect(isDomMovePendingChangeDraftInput(styleDraft)).toBe(false);
    expect(isDomMovePendingChangeDraftInput(domMoveDraft)).toBe(true);
    if (isDomMovePendingChangeDraftInput(domMoveDraft)) {
      expect(domMoveDraft.mutation.newPosition).toBe('before');
    }
  });
});
