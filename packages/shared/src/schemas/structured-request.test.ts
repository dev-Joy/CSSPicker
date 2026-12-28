import { describe, expect, it } from 'vitest';
import { MAX_STRUCTURED_REQUESTS, MAX_STRUCTURED_REQUEST_DECLARATIONS } from '../constants.js';
import { sampleDiff, sampleDraftInput, samplePendingChange } from '../testing/fixtures.js';
import { McpPendingChangeSchema, USER_DESIRED_VISUAL_RESULT_LABEL } from './mcp.js';
import {
  PendingChangeBaseSchema,
  PendingChangeDraftInputSchema,
  PendingChangeSchema,
} from './pending-change.js';
import type { StructuredRequest } from './structured-request.js';

// spec §6.1.19 — INT-20261225-011034
const TEXT = '모바일에서는 세로로';
const { reactTarget, styleContext } = samplePendingChange();
const verification = {
  confidence: 'exact' as const,
  rootResolutionSource: 'manual-binding' as const,
  originalLine: 1,
  originalColumn: 1,
  matchCount: 1,
};
const structuredParent = { reactTarget, affectedCount: 3 };
const responsive = (override: Partial<StructuredRequest> = {}): StructuredRequest => ({
  kind: 'responsive',
  viewport: { device: 'mobile' },
  declarations: [{ property: 'display', value: 'flex' }],
  text: TEXT,
  ...override,
});
const pin: StructuredRequest = { kind: 'pin-viewport', declarations: [], text: '위에 고정해줘' };
const onParent = responsive({ target: 'parent' });

const { styleRequest: _styleRequest, ...viewBase } = samplePendingChange({ changes: [] });
/** 저장·초안·MCP view 세 곳이 같은 규칙을 쓰는지 함께 본다. */
const verdicts = (fields: Record<string, unknown>): boolean[] => [
  PendingChangeSchema.safeParse({
    ...samplePendingChange({ changes: [], styleRequest: TEXT }),
    ...fields,
  }).success,
  PendingChangeDraftInputSchema.safeParse({
    ...sampleDraftInput(),
    changes: [],
    styleRequest: TEXT,
    ...fields,
  }).success,
  McpPendingChangeSchema.safeParse({
    ...viewBase,
    userDesiredVisualResult: { label: USER_DESIRED_VISUAL_RESULT_LABEL, text: TEXT },
    ...fields,
  }).success,
];
const ACCEPTED = [true, true, true];
const REJECTED = [false, false, false];

describe('structuredRequests · structuredParent (spec §6.1.19)', () => {
  it.each<[string, Record<string, unknown>]>([
    ['neither field', {}],
    ['a self request', { structuredRequests: [responsive(), pin] }],
    ['a parent request with its parent', { structuredRequests: [onParent], structuredParent }],
    [
      'both targets next to parentChange and styleReference',
      {
        structuredRequests: [onParent, responsive({ target: 'self' })],
        structuredParent,
        parentChange: { ...structuredParent, changes: [sampleDiff()] },
        styleReference: {
          location: null,
          classTokens: [],
          groups: ['color'],
          tokens: [],
          previewed: false,
        },
      },
    ],
    ['px bounds', { structuredRequests: [responsive({ viewport: { maxWidth: 767 } })] }],
    [
      'the most requests',
      { structuredRequests: Array.from({ length: MAX_STRUCTURED_REQUESTS }, () => pin) },
    ],
    [
      'a self request on a hover item',
      { structuredRequests: [pin], styleContext: { ...styleContext, pseudoState: 'hover' } },
    ],
  ])('accepts %s', (_name, fields) => {
    expect(verdicts(fields)).toEqual(ACCEPTED);
  });

  const declaration = (property: string, value: string) => ({
    structuredRequests: [responsive({ declarations: [{ property, value }] })],
  });
  it.each<[string, Record<string, unknown>]>([
    ['parent target without structuredParent', { structuredRequests: [onParent] }],
    ['structuredParent without requests', { structuredParent }],
    [
      'structuredParent without a parent request',
      { structuredRequests: [responsive()], structuredParent },
    ],
    [
      'parent target on another kind',
      { structuredRequests: [{ ...pin, target: 'parent' }], structuredParent },
    ],
    [
      'parent target on a hover item',
      {
        structuredRequests: [onParent],
        structuredParent,
        styleContext: { ...styleContext, pseudoState: 'hover' },
      },
    ],
    [
      'responsive without viewport',
      { structuredRequests: [{ ...pin, kind: 'responsive', text: TEXT }] },
    ],
    ['an empty viewport', { structuredRequests: [responsive({ viewport: {} })] }],
    [
      'viewport on another kind',
      { structuredRequests: [{ ...pin, viewport: { device: 'mobile' } }] },
    ],
    ['an unknown kind', { structuredRequests: [{ ...pin, kind: 'explode' }] }],
    [
      'too many requests',
      { structuredRequests: Array.from({ length: MAX_STRUCTURED_REQUESTS + 1 }, () => pin) },
    ],
    [
      'too many declarations',
      {
        structuredRequests: [
          responsive({
            declarations: Array.from({ length: MAX_STRUCTURED_REQUEST_DECLARATIONS + 1 }, () => ({
              property: 'gap',
              value: '1px',
            })),
          }),
        ],
      },
    ],
    ['an external url', declaration('background', 'url(https://x.test/a.png)')],
    ['a brace escape', declaration('color', 'red} body{color:red')],
    ['a broken property', declaration('col or', 'red')],
    ['a long text', { structuredRequests: [responsive({ text: 'a'.repeat(501) })] }],
    [
      'affectedCount 0',
      {
        structuredRequests: [onParent],
        structuredParent: { ...structuredParent, affectedCount: 0 },
      },
    ],
  ])('rejects %s', (_name, fields) => {
    expect(verdicts(fields)).toEqual(REJECTED);
  });

  it('does not count towards the minimum change', () => {
    const fields = { changes: [], structuredRequests: [responsive()] };
    expect(
      PendingChangeSchema.safeParse({
        ...samplePendingChange(),
        styleRequest: undefined,
        ...fields,
      }).success,
    ).toBe(false);
    expect(McpPendingChangeSchema.safeParse({ ...viewBase, ...fields }).success).toBe(false);
  });

  it('drops client verification from Draft input but keeps it when stored', () => {
    const fields = {
      structuredRequests: [onParent],
      structuredParent: { ...structuredParent, verification },
    };
    expect(PendingChangeSchema.parse({ ...samplePendingChange(), ...fields })).toMatchObject(
      fields,
    );
    const draft = PendingChangeDraftInputSchema.parse({ ...sampleDraftInput(), ...fields });
    expect(draft).toHaveProperty('structuredParent.affectedCount', 3);
    expect(draft).not.toHaveProperty('structuredParent.verification');
  });

  it('leaves only the original sentence for a version that does not know the fields', () => {
    const previous = PendingChangeBaseSchema.omit({
      structuredRequests: true,
      structuredParent: true,
    });
    const seen = previous.parse({
      ...samplePendingChange({ changes: [], styleRequest: TEXT }),
      structuredRequests: [onParent],
      structuredParent,
    });
    expect(seen).toMatchObject({ changes: [], styleRequest: TEXT });
    expect(JSON.stringify(seen)).not.toContain('structured');
    expect(PendingChangeSchema.safeParse(seen).success).toBe(true);
  });
});
