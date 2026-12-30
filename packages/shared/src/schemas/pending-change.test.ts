import { describe, expect, it } from 'vitest';
import {
  MAX_CHANGES_PER_ITEM,
  MAX_NOTE_LENGTH,
  MAX_RAW_CSS_LENGTH,
  MAX_SOURCE_PATH_HINTS,
  MAX_SOURCE_PATH_HINT_LENGTH,
  STYLE_REQUEST_MAX_LENGTH,
} from '../constants.js';
import { normalizeStyleRequest, sanitizeStyleRequest } from '../normalize/style-request.js';
import {
  CLIENT_CHANGE_ID_A,
  CLIENT_CHANGE_ID_B,
  sampleDiff,
  sampleDraftInput,
  samplePendingChange,
  sampleReactTarget,
} from '../testing/fixtures.js';
import type { DocumentTarget } from './document-target.js';
import {
  ChangeWarningSchema,
  PendingChangeBaseSchema,
  PendingChangeDraftInputSchema,
  PendingChangeSchema,
  TextChangePendingChangeDraftInputSchema,
  TextChangePendingChangeSchema,
  isDomMovePendingChange,
  isDomMovePendingChangeDraftInput,
  isTextChangePendingChange,
  isTextChangePendingChangeDraftInput,
} from './pending-change.js';

const sampleDocumentTarget = (): DocumentTarget => ({
  kind: 'single-html',
  documentPath: '/',
  selector: '#cta',
  selectorUnique: true,
  matchCount: 1,
  classTokens: ['btn'],
  styleRules: [{ styleIndex: 0, selectorText: '.btn', declarations: ['color: red'] }],
});

describe('PendingChangeSchema', () => {
  it('accepts a valid pending change', () => {
    const result = PendingChangeSchema.safeParse(samplePendingChange());
    expect(result.success).toBe(true);
  });

  it('accepts rawCss-only change (changes empty, rawCss non-empty)', () => {
    const result = PendingChangeSchema.safeParse(
      samplePendingChange({ changes: [], rawCss: 'padding: 4px;' }),
    );
    expect(result.success).toBe(true);
  });

  it('rejects when changes is empty and rawCss is absent or empty', () => {
    expect(PendingChangeSchema.safeParse(samplePendingChange({ changes: [] })).success).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], rawCss: '' })).success,
    ).toBe(false);
  });

  it('accepts styleRequest-only change and enforces trim/length/note boundaries', () => {
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({ changes: [], styleRequest: '배경색 토마토로' }),
      ).success,
    ).toBe(true);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], styleRequest: '   ' }))
        .success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], styleRequest: '\u0007' }))
        .success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], note: '메모만 입력' }))
        .success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({ changes: [], styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH) }),
      ).success,
    ).toBe(true);
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({
          changes: [],
          styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH + 1),
        }),
      ).success,
    ).toBe(false);
  });

  it('enforces changes/note/rawCss caps at the 100/65536 boundary (INT-20261206-130548 AC-04)', () => {
    const diffs = (count: number) =>
      Array.from({ length: count }, (_, index) => ({
        ...sampleDiff(),
        property: `padding-${index}`,
      }));
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: diffs(MAX_CHANGES_PER_ITEM) }))
        .success,
    ).toBe(true);
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({ changes: diffs(MAX_CHANGES_PER_ITEM + 1) }),
      ).success,
    ).toBe(false);

    for (const [field, limit] of [
      ['note', MAX_NOTE_LENGTH],
      ['rawCss', MAX_RAW_CSS_LENGTH],
    ] as const) {
      expect(
        PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ [field]: 'a'.repeat(limit) }))
          .success,
      ).toBe(true);
      expect(
        PendingChangeDraftInputSchema.safeParse(
          sampleDraftInput({ [field]: 'a'.repeat(limit + 1) }),
        ).success,
      ).toBe(false);
    }
  });

  it('requires skipReason iff status is skipped', () => {
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ status: 'skipped', skipReason: 'x' }))
        .success,
    ).toBe(true);
    expect(PendingChangeSchema.safeParse(samplePendingChange({ status: 'skipped' })).success).toBe(
      false,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ status: 'applied', skipReason: 'x' }))
        .success,
    ).toBe(false);
  });

  it('rejects invalid clientChangeId, createdAt, status and instanceCount', () => {
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ clientChangeId: 'not-a-uuid' })).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ createdAt: '2026-12-04' })).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse({ ...samplePendingChange(), status: 'unknown' }).success,
    ).toBe(false);
    expect(PendingChangeSchema.safeParse(samplePendingChange({ instanceCount: 0 })).success).toBe(
      false,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ instanceCount: null })).success,
    ).toBe(true);
  });

  it('accepts daemon-attached verification and warnings', () => {
    const result = PendingChangeSchema.safeParse(
      samplePendingChange({
        verification: {
          confidence: 'anchored',
          rootResolutionSource: 'absolute-path-walkup',
          projectRoot: '/work/app',
          resolvedFile: '/work/app/src/components/Button.tsx',
          resolvedRelativeFile: 'src/components/Button.tsx',
          originalLine: 42,
          originalColumn: 5,
          resolvedLine: 44,
          resolvedColumn: 5,
          lineDelta: 2,
          matchCount: 1,
        },
        warnings: [{ code: 'protected-area', message: 'node_modules' }],
      }),
    );
    expect(result.success).toBe(true);
  });
});

describe('PendingChangeDraftInputSchema', () => {
  it('accepts a draft input with clientChangeId', () => {
    const parsed = PendingChangeDraftInputSchema.parse(sampleDraftInput());
    expect(parsed.clientChangeId).toBe(CLIENT_CHANGE_ID_A);
  });

  it('requires clientChangeId', () => {
    const { clientChangeId: _omitted, ...withoutId } = sampleDraftInput();
    expect(PendingChangeDraftInputSchema.safeParse(withoutId).success).toBe(false);
  });

  it('strips daemon-assigned fields (id, createdAt, status, skipReason, verification)', () => {
    const parsed = PendingChangeDraftInputSchema.parse({
      ...sampleDraftInput(),
      id: 'x',
      createdAt: '2026-12-04T01:02:03.000Z',
      status: 'applied',
      skipReason: 'x',
      verification: { confidence: 'exact' },
    });
    expect(parsed).not.toHaveProperty('id');
    expect(parsed).not.toHaveProperty('createdAt');
    expect(parsed).not.toHaveProperty('status');
    expect(parsed).not.toHaveProperty('skipReason');
    expect(parsed).not.toHaveProperty('verification');
  });

  it('enforces changes/rawCss >= 1', () => {
    expect(PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [] })).success).toBe(
      false,
    );
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [], rawCss: 'a: b;' }))
        .success,
    ).toBe(true);
    expect(
      PendingChangeDraftInputSchema.safeParse(
        sampleDraftInput({ changes: [], styleRequest: '배경색 토마토로' }),
      ).success,
    ).toBe(true);
    expect(
      PendingChangeDraftInputSchema.safeParse(
        sampleDraftInput({ changes: [], styleRequest: '   ' }),
      ).success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(
        sampleDraftInput({ changes: [], styleRequest: '\u0007' }),
      ).success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [], note: '메모만' }))
        .success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(
        sampleDraftInput({ changes: [], styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH) }),
      ).success,
    ).toBe(true);
    expect(
      PendingChangeDraftInputSchema.safeParse(
        sampleDraftInput({
          changes: [],
          styleRequest: 'a'.repeat(STYLE_REQUEST_MAX_LENGTH + 1),
        }),
      ).success,
    ).toBe(false);
  });
});

describe('sanitizeStyleRequest', () => {
  it('strips C0/DEL, C1, Zero-Width, BiDi, and Unicode Tag characters while preserving tab and newline', () => {
    const input =
      '배경색\t토마토로\n\r\u0000\u0007\u0008\u000B\u000C\u001F\u007F\u0080\u009F\u200B\u200F\uFEFF\u202A\u202E\u2066\u2069\u{E0001}\u{E007F}변경';
    expect(sanitizeStyleRequest(input)).toBe('배경색\t토마토로\n변경');
  });

  it.each([
    ['U+00AD', '\u00AD'],
    ['U+061C', '\u061C'],
    ['U+180E', '\u180E'],
    ['U+2060', '\u2060'],
    ['U+2061', '\u2061'],
    ['U+2062', '\u2062'],
    ['U+2063', '\u2063'],
    ['U+2064', '\u2064'],
    ['U+206A', '\u206A'],
    ['U+206B', '\u206B'],
    ['U+206C', '\u206C'],
    ['U+206D', '\u206D'],
    ['U+206E', '\u206E'],
    ['U+206F', '\u206F'],
  ])('strips invisible format character %s (D3 extension)', (_label, char) => {
    expect(sanitizeStyleRequest(`토마토${char}로`)).toBe('토마토로');
  });

  it.each([
    ['U+3164', '\u3164'],
    ['U+115F', '\u115F'],
    ['U+FFA0', '\uFFA0'],
    ['U+2800', '\u2800'],
    ['U+034F', '\u034F'],
    ['U+FFF9', '\uFFF9'],
    ['U+FE0F', '\uFE0F'],
  ])('treats a lone %s fill/blank/invisible character as empty (D4 extension)', (_label, char) => {
    expect(sanitizeStyleRequest(char)).toBe('');
    expect(normalizeStyleRequest(char)).toBeUndefined();
  });

  it.each([
    ['U+FE00', '\uFE00'],
    ['U+FE0F', '\uFE0F'],
    ['U+E0100', '\u{E0100}'],
    ['U+E01EF', '\u{E01EF}'],
  ])('strips variation selector %s at the range boundary (D4 extension)', (_label, char) => {
    expect(sanitizeStyleRequest(char)).toBe('');
    expect(normalizeStyleRequest(char)).toBeUndefined();
  });

  it('preserves characters just outside the variation selector ranges', () => {
    expect(sanitizeStyleRequest('\uFE10')).toBe('\uFE10');
    expect(sanitizeStyleRequest('\u{E01F0}')).toBe('\u{E01F0}');
  });

  it('strips repeated variation selectors', () => {
    expect(sanitizeStyleRequest('\uFE0F\uFE0F')).toBe('');
  });

  it('keeps visible text while stripping fill and variation selectors (D4 extension)', () => {
    expect(sanitizeStyleRequest('배경색\u3164 토마토\uFE0F로')).toBe('배경색 토마토로');
    expect(sanitizeStyleRequest('배경\u2800\u034F색')).toBe('배경색');
    expect(sanitizeStyleRequest('❤\uFE0F 배경')).toBe('❤ 배경');
  });

  it('still preserves tab and newline after the D4 extension', () => {
    expect(sanitizeStyleRequest('\t\n')).toBe('\t\n');
    expect(normalizeStyleRequest('\t\n')).toBeUndefined();
  });

  it('rejects styleRequest consisting only of D4 invisible characters', () => {
    const styleRequest = '\u3164\uFE0F\u2800';
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], styleRequest })).success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [], styleRequest }))
        .success,
    ).toBe(false);
  });

  it('rejects styleRequest consisting only of invisible format characters', () => {
    const styleRequest = ' \u00AD\u061C\u180E\u2060\u2064\u206A\u206F ';
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], styleRequest })).success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ changes: [], styleRequest }))
        .success,
    ).toBe(false);
  });
});

describe('normalizeStyleRequest', () => {
  it('sanitizes then trims, returning undefined for empty results', () => {
    expect(normalizeStyleRequest(undefined)).toBeUndefined();
    expect(normalizeStyleRequest('  \u200B ')).toBeUndefined();
    expect(normalizeStyleRequest('\r\n')).toBeUndefined();
    expect(normalizeStyleRequest(' 토마토 \u202E')).toBe('토마토');
  });
});

describe('ChangeWarningSchema', () => {
  it('requires code and message', () => {
    expect(ChangeWarningSchema.safeParse({ code: 'x', message: 'y' }).success).toBe(true);
    expect(ChangeWarningSchema.safeParse({ code: 'x' }).success).toBe(false);
  });
});

describe('documentTarget (spec §6.1.11, INT-20261211-140648)', () => {
  it('keeps existing fixtures valid and omits the key when absent', () => {
    const parsed = PendingChangeSchema.parse(samplePendingChange());
    expect('documentTarget' in parsed).toBe(false);
    const draft = PendingChangeDraftInputSchema.parse(sampleDraftInput());
    expect('documentTarget' in draft).toBe(false);
  });

  it('accepts documentTarget on Base, PendingChange and Draft input', () => {
    const documentTarget = sampleDocumentTarget();
    expect(PendingChangeBaseSchema.safeParse(samplePendingChange({ documentTarget })).success).toBe(
      true,
    );
    expect(
      PendingChangeSchema.parse(samplePendingChange({ documentTarget })).documentTarget,
    ).toEqual(documentTarget);
    expect(
      PendingChangeDraftInputSchema.parse({ ...sampleDraftInput(), documentTarget }).documentTarget,
    ).toEqual(documentTarget);
  });

  it('rejects documentTarget over its limits', () => {
    const documentTarget = { ...sampleDocumentTarget(), selector: 'a'.repeat(513) };
    expect(PendingChangeSchema.safeParse(samplePendingChange({ documentTarget })).success).toBe(
      false,
    );
    expect(
      PendingChangeDraftInputSchema.safeParse({ ...sampleDraftInput(), documentTarget }).success,
    ).toBe(false);
  });
});

describe('sourcePathHints (INT-20261217-182318 §6.1.5)', () => {
  it('preserves sourcePathHints on PendingChange and Draft input', () => {
    const hints = ['/mnt/c/Users/dev/app/src/App.tsx', 'src/components/Button.tsx'];
    expect(
      PendingChangeSchema.parse(samplePendingChange({ sourcePathHints: hints })).sourcePathHints,
    ).toEqual(hints);
    expect(
      PendingChangeDraftInputSchema.parse(sampleDraftInput({ sourcePathHints: hints }))
        .sourcePathHints,
    ).toEqual(hints);
    expect('sourcePathHints' in PendingChangeSchema.parse(samplePendingChange())).toBe(false);
  });

  it('accepts the count and length boundaries', () => {
    const maxCount = Array.from(
      { length: MAX_SOURCE_PATH_HINTS },
      (_, index) => `src/file-${index}.tsx`,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ sourcePathHints: maxCount })).success,
    ).toBe(true);
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({ sourcePathHints: ['a'.repeat(MAX_SOURCE_PATH_HINT_LENGTH)] }),
      ).success,
    ).toBe(true);
  });

  it('rejects too many hints, an oversized hint, and an empty hint', () => {
    const tooMany = Array.from(
      { length: MAX_SOURCE_PATH_HINTS + 1 },
      (_, index) => `src/file-${index}.tsx`,
    );
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ sourcePathHints: tooMany })).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(
        samplePendingChange({
          sourcePathHints: ['a'.repeat(MAX_SOURCE_PATH_HINT_LENGTH + 1)],
        }),
      ).success,
    ).toBe(false);
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ sourcePathHints: [''] })).success,
    ).toBe(false);
    expect(
      PendingChangeDraftInputSchema.safeParse(sampleDraftInput({ sourcePathHints: [''] })).success,
    ).toBe(false);
  });
});

describe('styleProps (spec §6.1.12, INT-20261211-140650)', () => {
  const styleProps = {
    componentName: 'Button',
    variant: 'outlined',
    size: 'small',
    sx: { p: 2 },
  };

  it('preserves styleProps on Base, PendingChange and Draft input (AC-2)', () => {
    expect(PendingChangeBaseSchema.parse(samplePendingChange({ styleProps })).styleProps).toEqual(
      styleProps,
    );
    const parsedChange = PendingChangeSchema.parse(samplePendingChange({ styleProps }));
    expect(isDomMovePendingChange(parsedChange)).toBe(false);
    expect(isTextChangePendingChange(parsedChange)).toBe(false);
    if (!isDomMovePendingChange(parsedChange) && !isTextChangePendingChange(parsedChange)) {
      expect(parsedChange.styleProps).toEqual(styleProps);
    }
    const parsedDraft = PendingChangeDraftInputSchema.parse({ ...sampleDraftInput(), styleProps });
    expect(isDomMovePendingChangeDraftInput(parsedDraft)).toBe(false);
    expect(isTextChangePendingChangeDraftInput(parsedDraft)).toBe(false);
    if (!isDomMovePendingChangeDraftInput(parsedDraft) && !isTextChangePendingChangeDraftInput(parsedDraft)) {
      expect(parsedDraft.styleProps).toEqual(styleProps);
    }
  });

  it('omits the key when styleProps is absent', () => {
    expect('styleProps' in PendingChangeSchema.parse(samplePendingChange())).toBe(false);
    expect('styleProps' in PendingChangeDraftInputSchema.parse(sampleDraftInput())).toBe(false);
  });

  it('rejects a styleProps-only draft with the existing empty-change message (AC-8)', () => {
    const { styleRequest: _styleRequest, rawCss: _rawCss, ...rest } = sampleDraftInput();
    const result = PendingChangeDraftInputSchema.safeParse({ ...rest, changes: [], styleProps });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      'changes.length + (rawCss ? 1 : 0) + (styleRequest?.trim() ? 1 : 0) + (parentChange?.changes.length ?? 0) must be >= 1',
    );
  });
});

describe('styleReference (spec §6.1.17, INT-20261225-011037)', () => {
  const styleReference = {
    location: { file: 'src/Button.tsx', line: 3, column: 1, source: 'debugSource' as const },
    componentName: 'Button',
    classTokens: ['btn'],
    selector: '#save',
    groups: ['color' as const],
    tokens: [{ property: 'background-color', token: 'var(--primary)' }],
    previewed: false,
  };

  it('is optional and passes through PendingChange and Draft input', () => {
    expect('styleReference' in PendingChangeSchema.parse(samplePendingChange())).toBe(false);
    expect(PendingChangeSchema.parse(samplePendingChange({ styleReference }))).toMatchObject({
      styleReference,
    });
    expect(
      PendingChangeDraftInputSchema.parse({
        ...sampleDraftInput(),
        styleReference: { ...styleReference, location: null },
      }),
    ).toMatchObject({ styleReference: { location: null } });
  });

  it('does not count towards the minimum change', () => {
    expect(
      PendingChangeSchema.safeParse(samplePendingChange({ changes: [], styleReference })).success,
    ).toBe(false);
  });

  it.each([
    ['groups 0', { groups: [] }],
    ['unknown group', { groups: ['layout'] }],
    ['componentName 201', { componentName: 'a'.repeat(201) }],
    ['classTokens 21', { classTokens: Array.from({ length: 21 }, () => 'a') }],
    ['classToken 201', { classTokens: ['a'.repeat(201)] }],
    ['tokens 17', { tokens: Array.from({ length: 17 }, () => styleReference.tokens[0]) }],
  ])('rejects %s', (_name, override) => {
    const value = { ...samplePendingChange(), styleReference: { ...styleReference, ...override } };
    expect(PendingChangeSchema.safeParse(value).success).toBe(false);
  });
});

describe('parentChange (spec §6.1.18, INT-20261225-011031)', () => {
  const verification = {
    confidence: 'exact' as const,
    rootResolutionSource: 'manual-binding' as const,
    originalLine: 1,
    originalColumn: 1,
    matchCount: 1,
  };
  const parentChange = {
    reactTarget: samplePendingChange().reactTarget,
    changes: [sampleDiff()],
    affectedCount: 3,
  };

  it('is optional and counts towards the minimum change', () => {
    expect('parentChange' in PendingChangeSchema.parse(samplePendingChange())).toBe(false);
    expect(
      PendingChangeSchema.parse(
        samplePendingChange({ changes: [], parentChange: { ...parentChange, verification } }),
      ),
    ).toMatchObject({ parentChange: { affectedCount: 3, verification } });
    expect(
      PendingChangeDraftInputSchema.safeParse({
        ...sampleDraftInput(),
        changes: [],
        parentChange,
      }).success,
    ).toBe(true);
  });

  it('drops client verification from Draft input', () => {
    const parsed = PendingChangeDraftInputSchema.parse({
      ...sampleDraftInput(),
      parentChange: { ...parentChange, verification },
    });
    expect(parsed).toHaveProperty('parentChange.affectedCount', 3);
    expect(parsed).not.toHaveProperty('parentChange.verification');
  });

  it.each([
    ['changes 0', { changes: [] }],
    [
      'changes over limit',
      { changes: Array.from({ length: MAX_CHANGES_PER_ITEM + 1 }, sampleDiff) },
    ],
    ['affectedCount 0', { affectedCount: 0 }],
  ])('rejects %s', (_name, override) => {
    const value = { ...samplePendingChange(), parentChange: { ...parentChange, ...override } };
    expect(PendingChangeSchema.safeParse(value).success).toBe(false);
  });
});

describe('text_change (spec §6.1.20, INT-20261225-011038)', () => {
  const textDraft = () => ({
    kind: 'text_change' as const,
    clientChangeId: CLIENT_CHANGE_ID_B,
    origin: 'http://127.0.0.1:5173',
    pageUrl: 'http://localhost:5173/',
    tabId: 7,
    reactTarget: sampleReactTarget(),
    textChange: { before: '로그인', after: '시작하기', origin: 'unknown' as const },
    instanceCount: 2,
  });

  const textChangeItem = () => ({
    ...textDraft(),
    id: 'a1b2c3d4-5e6f-4789-80ab-cdef01234567',
    createdAt: '2026-12-29T00:00:00.000Z',
    status: 'pending' as const,
  });

  it('parses valid text_change pending change and draft input with type guards', () => {
    const parsed = PendingChangeSchema.parse(textChangeItem());
    expect(isTextChangePendingChange(parsed)).toBe(true);
    expect(isDomMovePendingChange(parsed)).toBe(false);
    if (isTextChangePendingChange(parsed)) {
      expect(parsed.textChange).toEqual({
        before: '로그인',
        after: '시작하기',
        origin: 'unknown',
      });
      expect(parsed.instanceCount).toBe(2);
    }

    const draft = PendingChangeDraftInputSchema.parse(textDraft());
    expect(isTextChangePendingChangeDraftInput(draft)).toBe(true);
    expect(isDomMovePendingChangeDraftInput(draft)).toBe(false);
    if (isTextChangePendingChangeDraftInput(draft)) {
      expect(draft.textChange.after).toBe('시작하기');
    }
  });

  it('enforces skipReason iff status === skipped on text_change', () => {
    expect(
      TextChangePendingChangeSchema.safeParse({
        ...textChangeItem(),
        status: 'skipped',
        skipReason: 'not-in-source',
      }).success,
    ).toBe(true);
    expect(
      TextChangePendingChangeSchema.safeParse({ ...textChangeItem(), status: 'skipped' }).success,
    ).toBe(false);
    expect(
      TextChangePendingChangeSchema.safeParse({ ...textChangeItem(), skipReason: 'extra' }).success,
    ).toBe(false);
  });

  it('rejects style fields or unknown keys on text_change (strict)', () => {
    for (const forbidden of [
      { changes: [] },
      { rawCss: 'color: red' },
      { styleRequest: '빨갛게' },
      { styleContext: samplePendingChange().styleContext },
      { screenshotId: 'shot-1' },
      { unknownKey: 1 },
    ]) {
      expect(
        TextChangePendingChangeSchema.safeParse({ ...textChangeItem(), ...forbidden }).success,
      ).toBe(false);
      expect(
        TextChangePendingChangeDraftInputSchema.safeParse({ ...textDraft(), ...forbidden }).success,
      ).toBe(false);
    }
  });
});
