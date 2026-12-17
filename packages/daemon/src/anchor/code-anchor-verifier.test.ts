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
import { createAnchorResultCache } from '../cache/anchor-result-cache.js';
import type { ProjectRootResolution } from '../root/project-root-resolver.js';
import {
  createCodeAnchorVerifier,
  maskCode,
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

  const verify = async (
    candidates: readonly string[],
    line: number,
    fingerprint: CodeFingerprint | null = FINGERPRINT,
    fs: AnchorFs = nodeFsDeps,
  ): Promise<SourceAnchorVerification> => {
    const result = await verifyAnchor({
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

  it('exact: match on the target line (drift 0) with a single file candidate', async () => {
    expect(await verify([files.button], 6)).toEqual({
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

  it('anchored: unique match 1~5 lines away records lineDelta (both directions)', async () => {
    expect(await verify([files.button], 3)).toMatchObject({
      confidence: 'anchored',
      resolvedLine: 6,
      resolvedColumn: 7,
      lineDelta: 3,
      matchCount: 1,
    });
    expect(await verify([files.button], 11)).toMatchObject({
      confidence: 'anchored',
      resolvedLine: 6,
      lineDelta: -5,
      matchCount: 1,
    });
  });

  it('clamps the slice to [1, totalLines] at the file start', async () => {
    // line 1 → slice [1, 6] — line 6 is +5
    expect(await verify([files.button], 1)).toMatchObject({ confidence: 'anchored', lineDelta: 5 });
  });

  it('ambiguous: drift of 6 lines falls outside line ± 5 (no-fingerprint-match)', async () => {
    expect(await verify([files.button], 12)).toMatchObject({
      confidence: 'ambiguous',
      matchCount: 0,
      reason: 'no-fingerprint-match',
    });
    expect((await verify([files.button], 12)).resolvedFile).toBeUndefined();
  });

  it('ambiguous: line-out-of-range when originalLine > totalLines (E-13)', async () => {
    expect(await verify([files.button], 15)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'line-out-of-range',
      matchCount: 0,
    });
    expect(await verify([files.button], 14)).toMatchObject({ reason: 'no-fingerprint-match' });
  });

  it('ambiguous: zero matches (no-fingerprint-match)', async () => {
    expect(
      await verify([files.button], 6, { ...FINGERPRINT, textSnippet: 'Cancel' }),
    ).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
    expect(
      await verify([files.button], 6, { ...FINGERPRINT, staticClassTokens: ['bt'] }),
    ).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
    });
    // ownerComponentName 선언 컨텍스트 불일치
    expect(
      await verify([files.button], 6, { ...FINGERPRINT, ownerComponentName: 'Card' }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match' });
  });

  it('ambiguous: multiple matches within line ± 5 are never promoted to anchored (E-11)', async () => {
    expect(
      await verify([files.toolbar], 5, { ...FINGERPRINT, ownerComponentName: 'Toolbar' }),
    ).toEqual({
      confidence: 'ambiguous',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      originalLine: 5,
      originalColumn: 3,
      matchCount: 2,
      reason: 'multiple-matches',
    });
  });

  it('ambiguous: a target-line match is not exact when another match exists within line ± 5 (E-11)', async () => {
    expect(
      await verify([files.toolbar], 4, { ...FINGERPRINT, ownerComponentName: 'Toolbar' }),
    ).toEqual({
      confidence: 'ambiguous',
      projectRoot: root,
      rootResolutionSource: 'manual-binding',
      originalLine: 4,
      originalColumn: 3,
      matchCount: 2,
      reason: 'multiple-matches',
    });
  });

  it('ambiguous: file-not-found for no candidates or an unreadable candidate', async () => {
    expect(await verify([], 6)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'file-not-found',
    });
    expect(await verify([join(root, 'src/Missing.tsx')], 6)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'file-not-found',
    });
  });

  it('passes upstream reasons through (path-outside-project-root · non-local-origin)', async () => {
    for (const reason of ['path-outside-project-root', 'non-local-origin'] as const) {
      const result = await verifyAnchor({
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

  it('same-name Button.tsx candidates: exactly one matching file is confirmed (E-10)', async () => {
    const result = await verify([files.uiButton, files.webButton], 6);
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

  it('same-name Button.tsx candidates: 0 or ≥2 matching files → duplicate-file-candidates', async () => {
    expect(await verify([files.uiButton, files.button], 6)).toEqual({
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
      await verify([files.uiButton, files.webButton], 6, { ...FINGERPRINT, textSnippet: 'Nope' }),
    ).toMatchObject({
      confidence: 'ambiguous',
      matchCount: 0,
      candidateFiles: [files.uiButton, files.webButton],
      reason: 'duplicate-file-candidates',
    });
  });

  it('insufficient fingerprint: no classes/text and the tag alone never confirms (E-12)', async () => {
    expect(await verify([files.button], 6, null)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'insufficient-fingerprint',
    });
    expect(await verify([files.button], 6, { staticClassTokens: [] })).toMatchObject({
      confidence: 'ambiguous',
      reason: 'insufficient-fingerprint',
    });
    expect(
      await verify([files.toolbar], 4, { jsxTagHint: 'button', staticClassTokens: [] }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 2, reason: 'insufficient-fingerprint' });
    // E-12: 태그 단독 지문은 유일 일치(matchCount === 1)여도 확정 금지
    expect(
      await verify([files.button], 6, { jsxTagHint: 'button', staticClassTokens: [] }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 1, reason: 'insufficient-fingerprint' });
  });

  it('E-12: a tag-only fingerprint is not rescued by an owner in comments/strings (§6.6.4)', async () => {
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
      await verify([card], 4, {
        jsxTagHint: 'button',
        staticClassTokens: [],
        ownerComponentName: 'Button',
      }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'insufficient-fingerprint' });
    // owner 가 선언 컨텍스트에 있어도 태그 단독 지문은 유일 일치로 확정되지 않는다.
    expect(
      await verify([files.button], 6, {
        jsxTagHint: 'button',
        staticClassTokens: [],
        ownerComponentName: 'Button',
      }),
    ).toMatchObject({ confidence: 'ambiguous', matchCount: 1, reason: 'insufficient-fingerprint' });
  });

  it('owner declaration context + strong fingerprint still resolves exact (§6.6.4)', async () => {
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
      await verify([panel], 2, {
        ownerComponentName: 'Panel',
        jsxTagHint: 'section',
        staticClassTokens: ['panel'],
        textSnippet: 'Body',
      }),
    ).toMatchObject({ confidence: 'exact', lineDelta: 0, matchCount: 1 });
  });

  it('textSnippet is compared after whitespace normalization across JSX lines', async () => {
    expect(
      await verify([files.button], 6, { ...FINGERPRINT, textSnippet: '  Save   ' }),
    ).toMatchObject({
      confidence: 'exact',
    });
    expect(
      await verify([files.button], 6, { jsxTagHint: 'button', staticClassTokens: ['primary'] }),
    ).toMatchObject({ confidence: 'exact' });
  });

  it('A: arrow-returned JSX is recognized as an opening tag', async () => {
    const inline = write(
      'src/components/Inline.tsx',
      ['export const Inline = () => <button className="btn">Save</button>;', ''].join('\n'),
    );
    expect(
      await verify([inline], 1, {
        ownerComponentName: 'Inline',
        jsxTagHint: 'button',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 1, lineDelta: 0, matchCount: 1 });

    const mapped = write(
      'src/components/Mapped.tsx',
      [
        'export function Mapped(props) {', // 1
        '  return props.items.map((x) => <button className="btn">Save</button>);', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([mapped], 2, {
        ownerComponentName: 'Mapped',
        jsxTagHint: 'button',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 2, lineDelta: 0, matchCount: 1 });

    const memoized = write(
      'src/components/Memoized.tsx',
      ['export const Memoized = memo(() => <button className="btn">Save</button>);', ''].join('\n'),
    );
    expect(
      await verify([memoized], 1, {
        ownerComponentName: 'Memoized',
        jsxTagHint: 'button',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 1, lineDelta: 0, matchCount: 1 });
  });

  it('A: JSX text in an arrow return is not a declaration context', async () => {
    const file = write(
      'src/components/ArrowText.tsx',
      [
        'export const ArrowText = (items) =>', // 1
        '  items.map((x) => <p>function Button</p>);', // 2
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 2, {
        ownerComponentName: 'Button',
        jsxTagHint: 'p',
        staticClassTokens: [],
        textSnippet: 'function Button',
      }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });
  });

  it('B: an owner name inside a regex literal is not a declaration', async () => {
    const file = write(
      'src/components/Regex.tsx',
      [
        'export function Card() {', // 1
        '  const pattern = /function Button/;', // 2
        '  return <button className="btn">Save</button>;', // 3
        '}', // 4
        '',
      ].join('\n'),
    );
    expect(await verify([file], 3)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
  });

  it('C: plain code and comment lines are not JSX text nodes (line-level path)', async () => {
    const file = write(
      'src/components/Note.tsx',
      [
        'export function Note() {', // 1
        '  const SAVE = "Save";', // 2
        '  // Save the day', // 3
        '  return <div>Body</div>;', // 4
        '}', // 5
        '',
      ].join('\n'),
    );
    for (const line of [2, 3]) {
      expect(
        await verify([file], line, {
          ownerComponentName: 'Note',
          staticClassTokens: [],
          textSnippet: 'Save',
        }),
      ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });
    }
    expect(
      await verify([file], 4, {
        ownerComponentName: 'Note',
        staticClassTokens: [],
        textSnippet: 'Body',
      }),
    ).toMatchObject({
      confidence: 'exact',
      resolvedLine: 4,
      lineDelta: 0,
      matchCount: 1,
    });
  });

  it('D: a className line inside a multi-line opening tag is matched via the tag span', async () => {
    const file = write(
      'src/components/MultiLine.tsx',
      [
        'export function MultiLine() {', // 1
        '  return (', // 2
        '    <div', // 3
        '      className="card"', // 4
        '      id="x"', // 5
        '    >', // 6
        '      Body', // 7
        '    </div>', // 8
        '  );', // 9
        '}', // 10
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 4, { ownerComponentName: 'MultiLine', staticClassTokens: ['card'] }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 4, lineDelta: 0, matchCount: 1 });
  });

  it('E: element context stops at anchor + 10 lines', async () => {
    const file = write(
      'src/components/Deep.tsx',
      [
        'export function Deep() {', // 1
        '  return (', // 2
        '    <div className="deep">', // 3
        '      <span>a</span>', // 4
        '      <span>b</span>', // 5
        '      <span>c</span>', // 6
        '      <span>d</span>', // 7
        '      <span>e</span>', // 8
        '      <span>f</span>', // 9
        '      <span>g</span>', // 10
        '      <span>h</span>', // 11
        '      <span>i</span>', // 12
        '      Target', // 13
        '      Extra', // 14
        '    </div>', // 15
        '  );', // 16
        '}', // 17
        '',
      ].join('\n'),
    );
    const fingerprint = (text: string): CodeFingerprint => ({
      ownerComponentName: 'Deep',
      jsxTagHint: 'div',
      staticClassTokens: ['deep'],
      textSnippet: text,
    });
    expect(await verify([file], 3, fingerprint('Target'))).toMatchObject({
      confidence: 'exact',
      resolvedLine: 3,
      lineDelta: 0,
      matchCount: 1,
    });
    expect(await verify([file], 3, fingerprint('Extra'))).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
  });

  it('F: an opening tag right after "}" on the same line is a candidate', async () => {
    const file = write(
      'src/components/Conditional.tsx',
      [
        'export function Conditional({ cond }) {', // 1
        '  return <div className="card">{cond}<button className="btn">Save</button></div>;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 2, {
        ownerComponentName: 'Conditional',
        jsxTagHint: 'button',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 2, lineDelta: 0, matchCount: 1 });
  });

  it('ambiguous: file-too-large above 5MB without reading the file', async () => {
    let reads = 0;
    const sizedFs = (size: number): AnchorFs => ({
      realpath: async (path) => path,
      stat: async (path) => {
        const stats = await nodeFsDeps.stat(path);
        return {
          size,
          mode: stats.mode,
          mtimeMs: stats.mtimeMs,
          ino: stats.ino,
          isFile: () => stats.isFile(),
          isDirectory: () => stats.isDirectory(),
        };
      },
      readFile: async (path, encoding) => {
        reads += 1;
        return nodeFsDeps.readFile(path, encoding);
      },
    });
    expect(
      await verify([files.button], 6, FINGERPRINT, sizedFs(ANCHOR_MAX_FILE_BYTES + 1)),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'file-too-large', matchCount: 0 });
    expect(reads).toBe(0);
    expect(
      await verify([files.button], 6, FINGERPRINT, sizedFs(ANCHOR_MAX_FILE_BYTES)),
    ).toMatchObject({
      confidence: 'exact',
    });
  });

  it('D1: a glob string containing "/*" does not mask the real declaration (T1)', async () => {
    const file = write(
      'src/components/Pattern.tsx',
      [
        'const GLOB = "./src/**";', // 1
        'export function Button() {', // 2
        '  return <button className="btn">Save</button>;', // 3
        '}', // 4
        '/* trailing note */', // 5
        '',
      ].join('\n'),
    );
    expect(await verify([file], 3)).toMatchObject({
      confidence: 'exact',
      resolvedLine: 3,
      lineDelta: 0,
      matchCount: 1,
    });
  });

  it('D2: JSX child text is not a declaration context (T2)', async () => {
    const file = write(
      'src/components/Toolbar.tsx',
      [
        'export function Toolbar() {', // 1
        '  return (', // 2
        '    <div className="card">', // 3
        '      <button className="btn">', // 4
        '        function Button() Save', // 5
        '      </button>', // 6
        '    </div>', // 7
        '  );', // 8
        '}', // 9
        '',
      ].join('\n'),
    );
    expect(await verify([file], 4)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
  });

  it('D3: element context follows same-tag depth and ignores nested self-closing tags (T3)', async () => {
    const file = write(
      'src/components/Card.tsx',
      [
        '<div className="card">', // 1
        '  <Icon />', // 2
        '  Save', // 3
        '</div>', // 4
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 1, {
        jsxTagHint: 'div',
        staticClassTokens: ['card'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', resolvedLine: 1, lineDelta: 0, matchCount: 1 });
  });

  it('E-13: every candidate out of range → line-out-of-range regardless of candidate count (T4)', async () => {
    const first = write('src/components/Old.tsx', 'const old = 1;\n');
    const second = write('src/components/New.tsx', 'const next = 2;\n');
    expect(await verify([first, second], 40)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'line-out-of-range',
      matchCount: 0,
    });
  });

  it('5MB: a too-large candidate keeps ambiguity even when another candidate matches (T5)', async () => {
    let reads = 0;
    const sizedFs: AnchorFs = {
      realpath: async (path) => path,
      stat: async (path) => {
        const stats = await nodeFsDeps.stat(path);
        const size = path === files.uiButton ? ANCHOR_MAX_FILE_BYTES + 1 : stats.size;
        return {
          size,
          mode: stats.mode,
          mtimeMs: stats.mtimeMs,
          ino: stats.ino,
          isFile: () => stats.isFile(),
          isDirectory: () => stats.isDirectory(),
        };
      },
      readFile: async (path, encoding) => {
        reads += 1;
        return nodeFsDeps.readFile(path, encoding);
      },
    };
    expect(await verify([files.uiButton, files.button], 6, FINGERPRINT, sizedFs)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'file-too-large',
      matchCount: 1,
      candidateFiles: [files.uiButton, files.button],
    });
    expect(reads).toBe(1);
  });

  it('5MB: a too-large candidate outranks duplicate-file-candidates (B1)', async () => {
    let reads = 0;
    const sizedFs: AnchorFs = {
      realpath: async (path) => path,
      stat: async (path) => {
        const stats = await nodeFsDeps.stat(path);
        const size = path === files.webButton ? ANCHOR_MAX_FILE_BYTES + 1 : stats.size;
        return {
          size,
          mode: stats.mode,
          mtimeMs: stats.mtimeMs,
          ino: stats.ino,
          isFile: () => stats.isFile(),
          isDirectory: () => stats.isDirectory(),
        };
      },
      readFile: async (path, encoding) => {
        reads += 1;
        return nodeFsDeps.readFile(path, encoding);
      },
    };
    expect(
      await verify([files.button, files.uiButton, files.webButton], 6, FINGERPRINT, sizedFs),
    ).toMatchObject({
      confidence: 'ambiguous',
      reason: 'file-too-large',
      matchCount: 2,
      candidateFiles: [files.button, files.uiButton, files.webButton],
    });
    expect(reads).toBe(2);
  });

  it('D2: comments, templates, plain strings and non-class attributes never match (T7)', async () => {
    const commented = write(
      'src/components/Commented.tsx',
      [
        'export function Toolbar() {', // 1
        '  return (', // 2
        '    <div className="card">', // 3
        '      // <button className="btn">Save</button>', // 4
        '    </div>', // 5
        '  );', // 6
        '}', // 7
        '',
      ].join('\n'),
    );
    expect(
      await verify([commented], 4, { ...FINGERPRINT, ownerComponentName: 'Toolbar' }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });

    const templated = write(
      'src/components/Templated.tsx',
      [
        'export function Toolbar() {', // 1
        '  const snippet = `', // 2
        '    <button className="btn">Save</button>', // 3
        '  `;', // 4
        '  return <span />;', // 5
        '}', // 6
        '',
      ].join('\n'),
    );
    expect(
      await verify([templated], 3, { ...FINGERPRINT, ownerComponentName: 'Toolbar' }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });

    const stringOnly = write(
      'src/components/StringOnly.tsx',
      [
        'export const previous = "btn";', // 1
        'export function Panel() {', // 2
        '  return <div>Nothing</div>;', // 3
        '}', // 4
        '',
      ].join('\n'),
    );
    expect(
      await verify([stringOnly], 1, { ownerComponentName: 'Panel', staticClassTokens: ['btn'] }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });

    const attrsOnly = write(
      'src/components/Icon.tsx',
      [
        'export function Icon() {', // 1
        '  return <i data-testid="btn" aria-label="Save" />;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([attrsOnly], 2, {
        ownerComponentName: 'Icon',
        jsxTagHint: 'i',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'ambiguous', reason: 'no-fingerprint-match', matchCount: 0 });
  });

  it('D1: line-start declarations without a preceding terminator still resolve (T8)', async () => {
    const asi = write(
      'src/components/Asi.tsx',
      [
        "import { cx } from './cx'", // 1
        'export function Button() {', // 2
        '  return <button className="btn">Save</button>;', // 3
        '}', // 4
        '',
      ].join('\n'),
    );
    expect(await verify([asi], 3)).toMatchObject({
      confidence: 'exact',
      resolvedLine: 3,
      lineDelta: 0,
      matchCount: 1,
    });

    const decorated = write(
      'src/components/O1.tsx',
      [
        "@Component({ selector: 'app-o1' })", // 1
        'export class O1 {', // 2
        '  render() {', // 3
        '    return <button className="btn">Save</button>;', // 4
        '  }', // 5
        '}', // 6
        '',
      ].join('\n'),
    );
    expect(
      await verify([decorated], 4, { ...FINGERPRINT, ownerComponentName: 'O1' }),
    ).toMatchObject({
      confidence: 'exact',
      resolvedLine: 4,
      lineDelta: 0,
      matchCount: 1,
    });

    const asiConst = write(
      'src/components/AsiConst.tsx',
      [
        'const helper = useMemo(() => 1)', // 1
        'export const O1 = () => (', // 2
        '  <button className="btn">Save</button>', // 3
        ');', // 4
        '',
      ].join('\n'),
    );
    expect(await verify([asiConst], 3, { ...FINGERPRINT, ownerComponentName: 'O1' })).toMatchObject(
      {
        confidence: 'exact',
        resolvedLine: 3,
        lineDelta: 0,
        matchCount: 1,
      },
    );
  });

  it('FR-12: textSnippet is compared against raw JSX text nodes (quotes, //, <)', async () => {
    const file = write(
      'src/components/Text.tsx',
      [
        'export function Text() {', // 1
        '  return (', // 2
        '    <p className="apostrophe">Don\'t Save</p>', // 3
        '    <p className="quote">Say "hi"</p>', // 4
        '    <p className="slash">see // here</p>', // 5
        '    <p className="angle">a < b</p>', // 6
        '  );', // 7
        '}', // 8
        '',
      ].join('\n'),
    );
    const snippet = async (
      line: number,
      token: string,
      text: string,
    ): Promise<SourceAnchorVerification> =>
      verify([file], line, {
        ownerComponentName: 'Text',
        jsxTagHint: 'p',
        staticClassTokens: [token],
        textSnippet: text,
      });
    expect(await snippet(3, 'apostrophe', "Don't Save")).toMatchObject({
      confidence: 'exact',
      matchCount: 1,
    });
    expect(await snippet(4, 'quote', 'Say "hi"')).toMatchObject({
      confidence: 'exact',
      matchCount: 1,
    });
    expect(await snippet(5, 'slash', 'see // here')).toMatchObject({
      confidence: 'exact',
      matchCount: 1,
    });
    expect(await snippet(6, 'angle', 'a < b')).toMatchObject({
      confidence: 'exact',
      matchCount: 1,
    });
  });

  it('E-11: two same-line elements are counted as two matches (ambiguous)', async () => {
    const file = write(
      'src/components/Pair.tsx',
      [
        'export function Pair() {', // 1
        '  return <button className="btn">Save</button><button className="btn">Save</button>;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(await verify([file], 2, { ...FINGERPRINT, ownerComponentName: 'Pair' })).toMatchObject({
      confidence: 'ambiguous',
      reason: 'multiple-matches',
      matchCount: 2,
    });
  });

  it('E-11: the second same-line element is judged with its own context', async () => {
    const file = write(
      'src/components/Mixed.tsx',
      [
        'export function Mixed() {', // 1
        '  return <button className="btn">Save</button><button className="icon">Go</button>;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 2, {
        ownerComponentName: 'Mixed',
        jsxTagHint: 'button',
        staticClassTokens: ['icon'],
        textSnippet: 'Go',
      }),
    ).toMatchObject({ confidence: 'exact', matchCount: 1 });
    expect(
      await verify([file], 2, {
        ownerComponentName: 'Mixed',
        jsxTagHint: 'button',
        staticClassTokens: ['btn'],
        textSnippet: 'Save',
      }),
    ).toMatchObject({ confidence: 'exact', matchCount: 1 });
  });

  it('D2: className outside an opening tag is not a class fingerprint', async () => {
    const file = write(
      'src/components/Chip.tsx',
      [
        'const RE = /className="btn"/;', // 1
        "const { className = 'btn' } = props;", // 2
        'export function Chip() {', // 3
        "  return <div className={cx(/* 'btn' */ 'chip')} />;", // 4
        '}', // 5
        '',
      ].join('\n'),
    );
    const fingerprint: CodeFingerprint = {
      ownerComponentName: 'Chip',
      jsxTagHint: 'div',
      staticClassTokens: ['btn'],
    };
    for (const line of [1, 2, 4]) {
      expect(await verify([file], line, fingerprint)).toMatchObject({
        confidence: 'ambiguous',
        reason: 'no-fingerprint-match',
        matchCount: 0,
      });
    }
  });

  it('D1: wrapped function declarations (memo/forwardRef) declare the owner', async () => {
    const memoFile = write(
      'src/components/Memo.tsx',
      [
        'export default memo(function Button() {', // 1
        '  return <button className="btn">Save</button>;', // 2
        '});', // 3
        '',
      ].join('\n'),
    );
    expect(await verify([memoFile], 2)).toMatchObject({
      confidence: 'exact',
      resolvedLine: 2,
      lineDelta: 0,
      matchCount: 1,
    });

    const refFile = write(
      'src/components/Forward.tsx',
      [
        'export const FancyButton = forwardRef(function Button(_props, ref) {', // 1
        '  return <button className="btn" ref={ref}>Save</button>;', // 2
        '});', // 3
        '',
      ].join('\n'),
    );
    expect(await verify([refFile], 2)).toMatchObject({ confidence: 'exact', matchCount: 1 });
  });

  it('§6.6.4: a JSX-looking regex literal is never an exact anchor candidate', async () => {
    const file = write(
      'src/components/Save.tsx',
      [
        'export function Save() {', // 1
        '  return /<button className="btn">Save<\\/button>/.test(x);', // 2
        '  const a = 1;', // 3
        '  const b = 2;', // 4
        '  const c = 3;', // 5
        '  const d = 4;', // 6
        '  const e = 5;', // 7
        '  return (', // 8
        '    <button className="btn">Save</button>', // 9
        '  );', // 10
        '}', // 11
        '',
      ].join('\n'),
    );
    const fingerprint: CodeFingerprint = { ...FINGERPRINT, ownerComponentName: 'Save' };
    // 정규식 리터럴 내부 `<Tag` 는 후보가 아니다(실제 요소는 창 밖 9행).
    expect(await verify([file], 2, fingerprint)).toMatchObject({
      confidence: 'ambiguous',
      reason: 'no-fingerprint-match',
      matchCount: 0,
    });
    // §6.1.9: 정규식 라인에서는 자동 반영(exact) 경로에 도달하지 않는다.
    expect((await verify([file], 2, fingerprint)).confidence).not.toBe('exact');
    expect(await verify([file], 9, fingerprint)).toMatchObject({
      confidence: 'exact',
      resolvedLine: 9,
      lineDelta: 0,
      matchCount: 1,
    });
  });

  it('§6.6.4: an opening tag immediately after JSX text is still a candidate', async () => {
    const file = write(
      'src/components/Labeled.tsx',
      [
        'export function Labeled() {', // 1
        '  return <p>Label <button className="btn">Save</button></p>;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([file], 2, { ...FINGERPRINT, ownerComponentName: 'Labeled' }),
    ).toMatchObject({
      confidence: 'exact',
      resolvedLine: 2,
      lineDelta: 0,
      matchCount: 1,
    });

    // 대조군: 텍스트 없이 시작하는 여는 태그는 기존대로 확정된다.
    const control = write(
      'src/components/Unlabeled.tsx',
      [
        'export function Unlabeled() {', // 1
        '  return <p><button className="btn">Save</button></p>;', // 2
        '}', // 3
        '',
      ].join('\n'),
    );
    expect(
      await verify([control], 2, { ...FINGERPRINT, ownerComponentName: 'Unlabeled' }),
    ).toMatchObject({ confidence: 'exact', matchCount: 1 });
  });

  it('createCodeAnchorVerifier binds fs for pipeline injection', async () => {
    const anchor = createCodeAnchorVerifier(nodeFsDeps);
    const verification = await anchor({
      candidates: [files.button],
      projectRoot: root,
      rootResolution: ROOT_MANUAL(root),
      location: location(6),
      fingerprint: FINGERPRINT,
    });
    expect(verification.confidence).toBe('exact');
  });
});

describe('maskCode (T6)', () => {
  it('single-pass scanning preserves length and newline positions across mixed literals', async () => {
    const source = [
      "const GLOB = './src/**'; // trailing comment", // 1
      '/* block', // 2
      '   comment */ const tpl = `a // b /* c */`;', // 3
      'const quoted = "x /* y */ z";', // 4
    ].join('\n');
    const masked = maskCode(source);
    expect(masked).toHaveLength(source.length);
    for (let index = 0; index < source.length; index += 1) {
      expect(masked[index] === '\n').toBe(source[index] === '\n');
    }
    expect(masked).not.toContain('/');
    expect(masked).not.toContain('trailing');
    expect(masked).not.toContain('block');
    expect(masked).not.toContain('quoted = "');
    expect(masked).not.toContain('a // b');
    expect(masked).toContain('const GLOB =');
    expect(masked).toContain('const tpl =');
    expect(masked).toContain('const quoted =');
  });

  it('keeps the declaration intact when a string contains "/*" (D1 root cause)', async () => {
    const masked = maskCode('const GLOB = "./src/**";\nexport function Button() {}\n/* note */');
    expect(masked).toContain('export function Button()');
    expect(masked).not.toContain('note');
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

  it('syncs file/line/column to resolved values and keeps the existing rawFile', async () => {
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

  it('preserves the original file in rawFile when none was recorded', async () => {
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

  it('leaves the location untouched for ambiguous or missing verification', async () => {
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

describe('anchor result cache integration (AC-03)', () => {
  let root: string;

  beforeEach(() => {
    root = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-anchor-cache-')));
    mkdirSync(join(root, 'src', 'components'), { recursive: true });
    writeFileSync(join(root, 'src', 'components', 'Button.tsx'), BUTTON_TSX);
  });
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it('skips re-verification on the second identical call and re-verifies after a file change', async () => {
    const file = join(root, 'src', 'components', 'Button.tsx');
    const anchors = createAnchorResultCache();
    const verifier = createCodeAnchorVerifier(nodeFsDeps, { anchors });
    const input = {
      candidates: [file],
      projectRoot: root,
      rootResolution: ROOT_MANUAL(root),
      location: {
        file: 'src/components/Button.tsx',
        line: 6,
        column: 3,
        source: 'debugSource' as const,
      },
      fingerprint: FINGERPRINT,
    };
    const first = await verifier(input);
    expect(first.confidence).toBe('exact');
    expect(anchors.stats()).toMatchObject({ entries: 1, misses: 1, hits: 0 });

    const second = await verifier(input);
    expect(second).toEqual(first);
    expect(anchors.stats()).toMatchObject({ entries: 1, hits: 1 });

    // 파일 변경(mtime/inode/size) → 새 키로 재검증
    writeFileSync(file, `${BUTTON_TSX}\n// moved\n`);
    const third = await verifier(input);
    expect(third.confidence).toBe('exact');
    expect(anchors.stats()).toMatchObject({ entries: 2, misses: 2 });
  });

  it('reason takes precedence over the cache and does not mutate cache stats', async () => {
    const file = join(root, 'src', 'components', 'Button.tsx');
    const anchors = createAnchorResultCache();
    const verifier = createCodeAnchorVerifier(nodeFsDeps, { anchors });
    const input = {
      candidates: [file],
      projectRoot: root,
      rootResolution: ROOT_MANUAL(root),
      location: {
        file: 'src/components/Button.tsx',
        line: 6,
        column: 3,
        source: 'debugSource' as const,
      },
      fingerprint: FINGERPRINT,
    };
    const first = await verifier(input);
    expect(first.confidence).toBe('exact');
    const stats = anchors.stats();
    const reasoned = await verifier({ ...input, reason: 'path-outside-project-root' });
    expect(reasoned).toMatchObject({
      confidence: 'ambiguous',
      reason: 'path-outside-project-root',
    });
    expect(anchors.stats()).toEqual(stats);
    expect(await verifier(input)).toEqual(first);
  });
});
