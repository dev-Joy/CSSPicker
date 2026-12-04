import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANCHOR_MAX_FILE_BYTES,
  SourceAnchorVerificationSchema,
  type CodeFingerprint,
  type SourceAnchorVerification,
  type SourceLocation,
} from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import type { ProjectRootResolution } from '../root/project-root-resolver.js';
import {
  createCodeAnchorVerifier,
  syncLocationWithVerification,
  verifyAnchor,
  type AnchorFs,
} from './code-anchor-verifier.js';

// AC-08 · spec §6.6.4 · E-10~E-14 — 실제 임시 파일 트리(realpath 절대경로)로 판정한다.
const BUTTON_TSX = [
  "import { cx } from './cx';", // 1
  '', // 2
  'export function Button() {', // 3
  '  return (', // 4
  '    <div className="wrapper">', // 5
  '      <button', // 6
  '        className="btn primary"', // 7
  '        type="button"', // 8
  '      >', // 9
  '        Save', // 10
  '      </button>', // 11
  '    </div>', // 12
  '  );', // 13
  '}', // 14
  '',
].join('\n');

const TWO_BUTTONS_TSX = [
  'export function Toolbar() {', // 1
  '  return (', // 2
  '    <nav>', // 3
  '      <button className="btn">Save</button>', // 4
  '      <span />', // 5
  '      <button className="btn">Save</button>', // 6
  '    </nav>', // 7
  '  );', // 8
  '}', // 9
  '',
].join('\n');

const OTHER_BUTTON_TSX = [
  'export function Button() {', // 1
  '  return <a className="link">Open</a>;', // 2
  '}', // 3
  '',
].join('\n');

const FINGERPRINT: CodeFingerprint = {
  ownerComponentName: 'Button',
  jsxTagHint: 'button',
  staticClassTokens: ['btn'],
  textSnippet: 'Save',
};

const ROOT_MANUAL = (projectRoot: string): ProjectRootResolution => ({
  projectRoot,
  source: 'manual-binding',
});

describe('verifyAnchor (AC-08)', () => {
  let root: string;
  let files: { button: string; toolbar: string; uiButton: string; webButton: string };

  const write = (relativePath: string, content: string): string => {
    const path = join(root, relativePath);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
    return path;
  };

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-anchor-')));
    files = {
      button: write('src/components/Button.tsx', BUTTON_TSX),
      toolbar: write('src/components/Toolbar.tsx', TWO_BUTTONS_TSX),
      uiButton: write('packages/ui/src/components/Button.tsx', BUTTON_TSX),
      webButton: write('apps/web/src/components/Button.tsx', OTHER_BUTTON_TSX),
    };
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  const location = (line: number, column = 3): SourceLocation => ({
    file: 'src/components/Button.tsx',
    line,
    column,
    source: 'debugSource',
  });

  const verify = (
    candidates: readonly string[],
    line: number,
    fingerprint: CodeFingerprint | null = FINGERPRINT,
    fs: AnchorFs = nodeFsDeps,
  ): SourceAnchorVerification => {
    const result = verifyAnchor({
      candidates,
      projectRoot: root,
      rootResolution: ROOT_MANUAL(root),
      location: location(line),
      ...(fingerprint === null ? {} : { fingerprint }),
      fs,
    });
    expect(SourceAnchorVerificationSchema.safeParse(result).success).toBe(true);
    return result;
  };

  it('exact: match on the target line (drift 0) with a single file candidate', () => {
    expect(verify([files.button], 6)).toEqual({
      confidence: 'exact',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      resolvedFile: files.button,
      resolvedRelativeFile: 'src/components/Button.tsx',
      originalLine: 6,
      originalColumn: 3,
      resolvedLine: 6,
      resolvedColumn: 3,
      lineDelta: 0,
      matchCount: 1,
    });
  });

  it('anchored: unique match 1~5 lines away records lineDelta (both directions)', () => {
    expect(verify([files.button], 3)).toMatchObject({
      confidence: 'anchored',
      resolvedLine: 6,
      resolvedColumn: 7,
      lineDelta: 3,
      matchCount: 1,
    });
    expect(verify([files.button], 11)).toMatchObject({
      confidence: 'anchored',
      resolvedLine: 6,
      lineDelta: -5,
      matchCount: 1,
    });
  });

  it('clamps the slice to [1, totalLines] at the file start', () => {
    // line 1 → slice [1, 6] — line 6 is +5
    expect(verify([files.button], 1)).toMatchObject({ confidence: 'anchored', lineDelta: 5 });
  });

  it('ambiguous: drift of 6 lines falls outside line ± 5 (no-fingerprint-match)', () => {
    expect(verify([files.button], 12)).toMatchObject({
      confidence: 'ambiguous',
      matchCount: 0,
      reason: 'no-fingerprint-match',
    });
    expect(verify([files.button], 12).resolvedFile).toBeUndefined();
  });

  it('ambiguous: line-out-of-range when originalLine > totalLines (E-13)', () => {
    expect(verify([files.button], 15)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'line-out-of-range',
      matchCount: 0,
    });
    expect(verify([files.button], 14)).toMatchObject({ reason: 'no-fingerprint-match' });
  });

  it('ambiguous: zero matches (no-fingerprint-match)', () => {
    expect(verify([files.button], 6, { ...FINGERPRINT, textSnippet: 'Cancel' })).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
    expect(verify([files.button], 6, { ...FINGERPRINT, staticClassTokens: ['bt'] })).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
    });
    // ownerComponentName 선언 컨텍스트 불일치
    expect(verify([files.button], 6, { ...FINGERPRINT, ownerComponentName: 'Card' })).toMatchObject(
      { confidence: 'ambiguous', reason: 'no-fingerprint-match' },
    );
  });

  it('ambiguous: multiple matches within line ± 5 are never promoted to anchored (E-11)', () => {
    expect(verify([files.toolbar], 5, { ...FINGERPRINT, ownerComponentName: 'Toolbar' })).toEqual({
      confidence: 'ambiguous',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      originalLine: 5,
      originalColumn: 3,
      matchCount: 2,
      reason: 'multiple-matches',
    });
  });

  it('ambiguous: a target-line match is not exact when another match exists within line ± 5 (E-11)', () => {
    expect(verify([files.toolbar], 4, { ...FINGERPRINT, ownerComponentName: 'Toolbar' })).toEqual({
      confidence: 'ambiguous',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      originalLine: 4,
      originalColumn: 3,
      matchCount: 2,
      reason: 'multiple-matches',
    });
  });

  it('ambiguous: file-not-found for no candidates or an unreadable candidate', () => {
    expect(verify([], 6)).toMatchObject({ confidence: 'ambiguous', reason: 'file-not-found' });
    expect(verify([join(root, 'src/Missing.tsx')], 6)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'file-not-found',
    });
  });

  it('passes upstream reasons through (path-outside-project-root · non-local-origin)', () => {
    for (const reason of ['path-outside-project-root', 'non-local-origin'] as const) {
      const result = verifyAnchor({
        candidates: [],
        rootResolution: { source: 'unresolved', reason },
        location: location(6),
        fingerprint: FINGERPRINT,
        reason,
        fs: nodeFsDeps,
      });
      expect(result).toEqual({
        confidence: 'ambiguous',
        rootResolutionSource: 'unresolved',
        originalLine: 6,
        originalColumn: 3,
        matchCount: 0,
        reason,
      });
    }
  });

  it('same-name Button.tsx candidates: exactly one matching file is confirmed (E-10)', () => {
    const result = verify([files.uiButton, files.webButton], 6);
    expect(result).toMatchObject({
      confidence: 'anchored',
      resolvedFile: files.uiButton,
      resolvedRelativeFile: 'packages/ui/src/components/Button.tsx',
      resolvedLine: 6,
      lineDelta: 0,
      matchCount: 1,
    });
    expect(result.candidateFiles).toBeUndefined();
  });

  it('same-name Button.tsx candidates: 0 or ≥2 matching files → duplicate-file-candidates', () => {
    expect(verify([files.uiButton, files.button], 6)).toEqual({
      confidence: 'ambiguous',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      originalLine: 6,
      originalColumn: 3,
      matchCount: 2,
      candidateFiles: [files.uiButton, files.button],
      reason: 'duplicate-file-candidates',
    });
    expect(
      verify([files.uiButton, files.webButton], 6, { ...FINGERPRINT, textSnippet: 'Nope' }),
    ).toMatchObject({
      confidence: 'ambiguous',
      matchCount: 0,
      candidateFiles: [files.uiButton, files.webButton],
      reason: 'duplicate-file-candidates',
    });
  });

  it('insufficient fingerprint: no classes/text and the tag alone never confirms (E-12)', () => {
    expect(verify([files.button], 6, null)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'insufficient-fingerprint',
    });
    expect(verify([files.button], 6, { staticClassTokens: [] })).toMatchObject({
      confidence: 'ambiguous',
      reason: 'insufficient-fingerprint',
    });
    expect(
      verify([files.toolbar], 4, { jsxTagHint: 'button', staticClassTokens: [] }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 2, reason: 'insufficient-fingerprint' });
    // E-12: 태그 단독 지문은 유일 일치(matchCount === 1)여도 확정 금지
    expect(
      verify([files.button], 6, { jsxTagHint: 'button', staticClassTokens: [] }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 1, reason: 'insufficient-fingerprint' });
  });

  it('E-12: a tag-only fingerprint is not rescued by an owner in comments/strings (§6.6.4)', () => {
    const card = write(
      'src/components/Card.tsx',
      [
        '// Button 스타일을 참고한 Card', // 1
        'const note = "Button";', // 2
        'export function Card() {', // 3
        '  return <button className="card">Open</button>;', // 4
        '}', // 5
        '',
      ].join('\n'),
    );
    expect(
      verify([card], 4, {
        jsxTagHint: 'button',
        staticClassTokens: [],
        ownerComponentName: 'Button',
      }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'insufficient-fingerprint' });
    // owner 가 선언 컨텍스트에 있어도 태그 단독 지문은 유일 일치로 확정되지 않는다.
    expect(
      verify([files.button], 6, {
        jsxTagHint: 'button',
        staticClassTokens: [],
        ownerComponentName: 'Button',
      }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 1, reason: 'insufficient-fingerprint' });
  });

  it('owner declaration context + strong fingerprint still resolves exact (§6.6.4)', () => {
    const panel = write(
      'src/components/Panel.tsx',
      [
        'export const Panel = () => (', // 1
        '  <section className="panel">Body</section>', // 2
        ');', // 3
        '',
      ].join('\n'),
    );
    expect(
      verify([panel], 2, {
        ownerComponentName: 'Panel',
        jsxTagHint: 'section',
        staticClassTokens: ['panel'],
        textSnippet: 'Body',
      }),
    ).toMatchObject({ confidence: 'exact', lineDelta: 0, matchCount: 1 });
  });

  it('textSnippet is compared after whitespace normalization across JSX lines', () => {
    expect(verify([files.button], 6, { ...FINGERPRINT, textSnippet: '  Save   ' })).toMatchObject({
      confidence: 'exact',
    });
    expect(
      verify([files.button], 6, { jsxTagHint: 'button', staticClassTokens: ['primary'] }),
    ).toMatchObject({ confidence: 'exact' });
  });

  it('ambiguous: file-too-large above 5MB without reading the file', () => {
    let reads = 0;
    const sizedFs = (size: number): AnchorFs => ({
      statSync: (path) => {
        const stats = nodeFsDeps.statSync(path);
        return {
          size,
          mode: stats.mode,
          isFile: () => stats.isFile(),
          isDirectory: () => stats.isDirectory(),
        };
      },
      readFileSync: (path, encoding) => {
        reads += 1;
        return nodeFsDeps.readFileSync(path, encoding);
      },
    });
    expect(
      verify([files.button], 6, FINGERPRINT, sizedFs(ANCHOR_MAX_FILE_BYTES + 1)),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'file-too-large', matchCount: 0 });
    expect(reads).toBe(0);
    expect(verify([files.button], 6, FINGERPRINT, sizedFs(ANCHOR_MAX_FILE_BYTES))).toMatchObject({
      confidence: 'exact',
    });
  });

  it('createCodeAnchorVerifier binds fs for pipeline injection', () => {
    const anchor = createCodeAnchorVerifier(nodeFsDeps);
    expect(
      anchor({
        candidates: [files.button],
        projectRoot: root,
        rootResolution: ROOT_MANUAL(root),
        location: location(6),
        fingerprint: FINGERPRINT,
      }).confidence,
    ).toBe('exact');
  });
});

describe('syncLocationWithVerification (file:line:column 동기화)', () => {
  const verification = (
    overrides: Partial<SourceAnchorVerification>,
  ): SourceAnchorVerification => ({
    confidence: 'anchored',
    projectRoot: '/repo',
    rootResolutionSource: 'manual-binding',
    resolvedFile: '/repo/packages/ui/src/components/Button.tsx',
    resolvedRelativeFile: 'packages/ui/src/components/Button.tsx',
    originalLine: 3,
    originalColumn: 1,
    resolvedLine: 6,
    resolvedColumn: 7,
    lineDelta: 3,
    matchCount: 1,
    ...overrides,
  });

  it('syncs file/line/column to resolved values and keeps the existing rawFile', () => {
    const location: SourceLocation = {
      file: 'src/components/Button.tsx',
      line: 3,
      column: 1,
      source: 'debugStack+sourcemap',
      rawFile: 'http://localhost:5173/src/components/Button.tsx?t=1',
    };
    expect(syncLocationWithVerification(location, verification({}))).toEqual({
      file: 'packages/ui/src/components/Button.tsx',
      line: 6,
      column: 7,
      source: 'debugStack+sourcemap',
      rawFile: 'http://localhost:5173/src/components/Button.tsx?t=1',
    });
  });

  it('preserves the original file in rawFile when none was recorded', () => {
    const location: SourceLocation = {
      file: 'src/components/Button.tsx',
      line: 3,
      column: 1,
      source: 'debugSource',
    };
    expect(syncLocationWithVerification(location, verification({}))).toMatchObject({
      file: 'packages/ui/src/components/Button.tsx',
      rawFile: 'src/components/Button.tsx',
    });
    const same = verification({ resolvedRelativeFile: 'src/components/Button.tsx' });
    expect(syncLocationWithVerification(location, same)).toEqual({
      ...location,
      line: 6,
      column: 7,
    });
  });

  it('leaves the location untouched for ambiguous or missing verification', () => {
    const location: SourceLocation = { file: 'a.tsx', line: 2, column: 1, source: 'debugSource' };
    expect(
      syncLocationWithVerification(
        location,
        verification({ confidence: 'ambiguous', reason: 'multiple-matches' }),
      ),
    ).toBe(location);
    expect(syncLocationWithVerification(location, undefined)).toBe(location);
  });
});
