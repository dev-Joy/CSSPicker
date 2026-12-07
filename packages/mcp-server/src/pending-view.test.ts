import { describe, expect, it } from 'vitest';
import {
  McpListPendingResultSchema,
  USER_DESIRED_VISUAL_RESULT_LABEL,
  type PendingChange,
} from '@csspicker/shared';
import { samplePendingChange } from '../../shared/src/testing/fixtures.js';
import { toMcpListPendingResult, toMcpPendingChange } from './pending-view.js';

const change = (overrides: Partial<PendingChange> = {}): PendingChange =>
  samplePendingChange({ changes: [], ...overrides });

describe('toMcpPendingChange (D-S6)', () => {
  it('moves styleRequest into the labeled userDesiredVisualResult field', () => {
    const view = toMcpPendingChange(change({ styleRequest: '배경색 토마토로', note: '메모' }));
    expect('styleRequest' in view).toBe(false);
    expect(view.userDesiredVisualResult).toEqual({
      label: USER_DESIRED_VISUAL_RESULT_LABEL,
      text: '배경색 토마토로',
    });
    expect(view.note).toBe('메모');
  });

  it('omits userDesiredVisualResult when styleRequest is absent', () => {
    const view = toMcpPendingChange(change({ rawCss: 'color: red' }));
    expect('styleRequest' in view).toBe(false);
    expect('userDesiredVisualResult' in view).toBe(false);
    expect(view.rawCss).toBe('color: red');
  });
});

describe('toMcpListPendingResult', () => {
  it('maps every change and keeps warnings', () => {
    const warnings = [{ code: 'workspace-root-not-provided', message: 'x' }];
    const result = toMcpListPendingResult({
      changes: [change({ styleRequest: '배경색 토마토로' }), change({ rawCss: 'a: b' })],
      warnings,
    });
    expect(McpListPendingResultSchema.parse(result)).toEqual(result);
    expect(result.warnings).toEqual(warnings);
    expect(JSON.stringify(result)).not.toContain('"styleRequest"');
  });

  it('omits warnings when absent', () => {
    expect('warnings' in toMcpListPendingResult({ changes: [] })).toBe(false);
  });
});
