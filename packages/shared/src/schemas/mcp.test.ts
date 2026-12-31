import { describe, expect, it } from 'vitest';
import { samplePendingChange } from '../testing/fixtures.js';
import {
  MarkChangesAppliedArgsSchema,
  McpListPendingResultSchema,
  McpPendingChangeSchema,
  McpWorkflowHintSchema,
  RenewChangesArgsSchema,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  UserDesiredVisualResultSchema,
} from './mcp.js';
import { isDomMovePendingChange, isTextChangePendingChange } from './pending-change.js';

const styleOnlyView = () => {
  const { styleRequest: _styleRequest, ...rest } = samplePendingChange({ changes: [] });
  return {
    ...rest,
    userDesiredVisualResult: { label: USER_DESIRED_VISUAL_RESULT_LABEL, text: '배경색 토마토로' },
  };
};

describe('UserDesiredVisualResultSchema', () => {
  it('requires the fixed label', () => {
    expect(
      UserDesiredVisualResultSchema.safeParse({
        label: USER_DESIRED_VISUAL_RESULT_LABEL,
        text: 'x',
      }).success,
    ).toBe(true);
    expect(
      UserDesiredVisualResultSchema.safeParse({ label: 'instructions', text: 'x' }).success,
    ).toBe(false);
  });
});

describe('McpPendingChangeSchema / McpListPendingResultSchema', () => {
  it('accepts a styleRequest-only view with empty changes', () => {
    expect(McpPendingChangeSchema.safeParse(styleOnlyView()).success).toBe(true);
    expect(McpListPendingResultSchema.safeParse({ changes: [styleOnlyView()] }).success).toBe(true);
  });

  it('accepts a parentChange-only view (INT-20261225-011031)', () => {
    const { reactTarget, changes } = samplePendingChange();
    const { userDesiredVisualResult: _visual, ...view } = styleOnlyView();
    expect(McpPendingChangeSchema.safeParse(view).success).toBe(false);
    expect(
      McpPendingChangeSchema.safeParse({
        ...view,
        parentChange: { reactTarget, changes, affectedCount: 1 },
      }).success,
    ).toBe(true);
  });

  it('rejects a view whose label does not match', () => {
    expect(
      McpPendingChangeSchema.safeParse({
        ...styleOnlyView(),
        userDesiredVisualResult: { label: 'system', text: '배경색 토마토로' },
      }).success,
    ).toBe(false);
  });

  it('passes documentTarget through (INT-20261211-140648)', () => {
    const documentTarget = {
      kind: 'single-html' as const,
      documentPath: '/',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
      styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
    };
    const parsed = McpPendingChangeSchema.parse({ ...styleOnlyView(), documentTarget });
    expect(parsed.documentTarget).toEqual(documentTarget);
  });

  it('passes styleProps through (INT-20261211-140650)', () => {
    const styleProps = { componentName: 'Paper', sx: { p: 2 } };
    const parsed = McpPendingChangeSchema.parse({ ...styleOnlyView(), styleProps });
    expect(isDomMovePendingChange(parsed)).toBe(false);
    expect(isTextChangePendingChange(parsed)).toBe(false);
    if (!isDomMovePendingChange(parsed) && !isTextChangePendingChange(parsed)) {
      expect(parsed.styleProps).toEqual(styleProps);
      expect(parsed.userDesiredVisualResult).toEqual(styleOnlyView().userDesiredVisualResult);
    }
  });

  it('does not keep a raw styleRequest key after parsing', () => {
    const parsed = McpPendingChangeSchema.parse({ ...styleOnlyView(), styleRequest: 'x' });
    expect('styleRequest' in parsed).toBe(false);
  });

  it('accepts a text_change view (INT-20261225-011038)', () => {
    const { id, clientChangeId, createdAt, origin, pageUrl, tabId, status, reactTarget } =
      samplePendingChange();
    const item = {
      id,
      clientChangeId,
      createdAt,
      origin,
      pageUrl,
      tabId,
      status,
      reactTarget,
      kind: 'text_change' as const,
      textChange: { before: '로그인', after: '시작하기', origin: 'list-data' as const },
    };
    const parsed = McpPendingChangeSchema.parse(item);
    expect(isTextChangePendingChange(parsed)).toBe(true);
    expect(McpListPendingResultSchema.safeParse({ changes: [item] }).success).toBe(true);
  });
});

describe('claimToken MCP schemas (INT-20261206-185959)', () => {
  it('validates renew_changes args', () => {
    expect(RenewChangesArgsSchema.safeParse({ ids: ['a'], claimToken: 't' }).success).toBe(true);
    expect(RenewChangesArgsSchema.safeParse({ ids: [], claimToken: 't' }).success).toBe(false);
    expect(RenewChangesArgsSchema.safeParse({ ids: ['a'], claimToken: '' }).success).toBe(false);
    expect(RenewChangesArgsSchema.safeParse({ ids: ['a'] }).success).toBe(false);
  });

  it('accepts list results with or without claimToken / claimedAt', () => {
    expect(McpListPendingResultSchema.safeParse({ changes: [] }).success).toBe(true);
    expect(
      McpListPendingResultSchema.safeParse({
        changes: [styleOnlyView()],
        claimToken: 'a'.repeat(64),
        claimedAt: '2026-12-04T01:02:03.000Z',
      }).success,
    ).toBe(true);
    expect(
      McpListPendingResultSchema.safeParse({ changes: [], claimedAt: 'yesterday' }).success,
    ).toBe(false);
  });
});

describe('McpWorkflowHintSchema / intent skipped closing (INT-20261231-155156)', () => {
  const validHint = {
    confirmBeforeApply: true as const,
    detectedWorkflow: 'zloom' as const,
    suggestedSkill: 'z-intent-create',
    skipReasonPrefix: 'intent:',
  };

  it('validates McpWorkflowHintSchema fields', () => {
    expect(McpWorkflowHintSchema.parse(validHint)).toEqual(validHint);
    expect(
      McpWorkflowHintSchema.safeParse({ ...validHint, confirmBeforeApply: false }).success,
    ).toBe(false);
    expect(
      McpWorkflowHintSchema.safeParse({ ...validHint, detectedWorkflow: 'other' }).success,
    ).toBe(false);
    expect(McpWorkflowHintSchema.safeParse({ ...validHint, suggestedSkill: '' }).success).toBe(
      false,
    );
    expect(McpWorkflowHintSchema.safeParse({ ...validHint, skipReasonPrefix: '' }).success).toBe(
      false,
    );
  });

  it('accepts McpListPendingResultSchema with valid workflowHint or omitted, and rejects invalid', () => {
    const withHint = McpListPendingResultSchema.parse({
      changes: [styleOnlyView()],
      workflowHint: validHint,
    });
    expect(withHint.workflowHint).toEqual(validHint);

    const withoutHint = McpListPendingResultSchema.parse({ changes: [styleOnlyView()] });
    expect('workflowHint' in withoutHint).toBe(false);

    expect(
      McpListPendingResultSchema.safeParse({
        changes: [styleOnlyView()],
        workflowHint: { ...validHint, confirmBeforeApply: false },
      }).success,
    ).toBe(false);
  });

  it('accepts MarkChangesAppliedArgsSchema with empty ids and intent:<INT-ID> skipped items', () => {
    expect(
      MarkChangesAppliedArgsSchema.parse({
        ids: [],
        skipped: [{ id: 'chg-1', reason: 'intent:INT-20261231-155156' }],
      }),
    ).toEqual({
      ids: [],
      skipped: [{ id: 'chg-1', reason: 'intent:INT-20261231-155156' }],
    });

    expect(
      MarkChangesAppliedArgsSchema.parse({
        ids: [],
        skipped: [{ id: 'chg-1', reason: 'intent:INT-20261231-155156' }],
        claimToken: 'a'.repeat(64),
      }),
    ).toEqual({
      ids: [],
      skipped: [{ id: 'chg-1', reason: 'intent:INT-20261231-155156' }],
      claimToken: 'a'.repeat(64),
    });
  });
});
