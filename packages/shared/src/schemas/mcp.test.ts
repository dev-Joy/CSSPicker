import { describe, expect, it } from 'vitest';
import { samplePendingChange } from '../testing/fixtures.js';
import {
  McpListPendingResultSchema,
  McpPendingChangeSchema,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  UserDesiredVisualResultSchema,
} from './mcp.js';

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

  it('rejects a view whose label does not match', () => {
    expect(
      McpPendingChangeSchema.safeParse({
        ...styleOnlyView(),
        userDesiredVisualResult: { label: 'system', text: '배경색 토마토로' },
      }).success,
    ).toBe(false);
  });

  it('does not keep a raw styleRequest key after parsing', () => {
    const parsed = McpPendingChangeSchema.parse({ ...styleOnlyView(), styleRequest: 'x' });
    expect('styleRequest' in parsed).toBe(false);
  });
});
