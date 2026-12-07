import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SourceLocationSchema } from '@csspicker/shared';
import { nodeFsDeps } from '../fs-deps.js';
import {
  createDefinitionLocationResolver,
  resolveDefinitionLocation,
} from './definition-location-resolver.js';

// AC-14 · spec §6.6.6 — 유일 선언 1건만 definitionLocation 으로 채택하고, 실패는 null(크래시 금지).

const FUNCTION_DECL = [
  'export function Button() {',
  '  return <button type="button" />;',
  '}',
  '',
].join('\n');

const CONST_ARROW = [
  "import { useState } from 'react';",
  '',
  'export const Button = () => {',
  '  return <button type="button" />;',
  '};',
  '',
].join('\n');

const DEFAULT_EXPORT = [
  "import './styles.css';",
  '',
  'export default function Button() {',
  '  return <button type="button" />;',
  '}',
  '',
].join('\n');

const CLASS_COMPONENT = [
  'export class Button extends Component {',
  '  render() {',
  '    return <button type="button" />;',
  '  }',
  '}',
  '',
].join('\n');

const MEMO_WRAPPED = ['export const Button = memo(() => <button type="button" />);', ''].join('\n');

const FORWARD_REF_WRAPPED = [
  'export const Button = forwardRef((props, ref) => <input ref={ref} {...props} />);',
  '',
].join('\n');

const FAKE_DECLARATIONS = [
  '// function Button() {}',
  'const label = "function Button() {}";',
  'const template = `class Button {}`;',
  '/* export default function Button() {} */',
  'export function Card() {}',
  '',
].join('\n');

describe('resolveDefinitionLocation (AC-14)', () => {
  let base: string;

  beforeEach(() => {
    base = realpathSync(mkdtempSync(join(tmpdir(), 'csspicker-definition-')));
  });

  afterEach(() => {
    rmSync(base, { recursive: true, force: true });
  });

  const write = (name: string, content: string): string => {
    const file = join(base, 'src', name);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
    return file;
  };

  const resolve = (
    name: string,
    candidateFiles: readonly string[],
    extra: { ownerLine?: number; source?: 'debugSource' | 'debugStack+sourcemap' } = {},
  ) =>
    resolveDefinitionLocation(
      {
        name,
        candidateFiles,
        ...(extra.ownerLine === undefined ? {} : { ownerLine: extra.ownerLine }),
        source: extra.source ?? 'debugSource',
      },
      nodeFsDeps,
    );

  it('resolves a function declaration with its 1-based column and inherited source', async () => {
    const file = write('Button.tsx', FUNCTION_DECL);
    const location = await resolve('Button', [file], { source: 'debugStack+sourcemap' });
    expect(location).toEqual({ file, line: 1, column: 8, source: 'debugStack+sourcemap' });
    expect(SourceLocationSchema.safeParse(location).success).toBe(true);
  });

  it('resolves a const arrow function', async () => {
    const file = write('Button.tsx', CONST_ARROW);
    expect(await resolve('Button', [file])).toMatchObject({ file, line: 3, column: 8 });
  });

  it('resolves an export default function declaration', async () => {
    const file = write('Button.tsx', DEFAULT_EXPORT);
    expect(await resolve('Button', [file])).toMatchObject({ file, line: 3, column: 16 });
  });

  it('resolves a class component declaration', async () => {
    const file = write('Button.tsx', CLASS_COMPONENT);
    expect(await resolve('Button', [file])).toMatchObject({ file, line: 1, column: 8 });
  });

  it('keeps the nearest unique declaration above ownerLine', async () => {
    const file = write(
      'Button.tsx',
      ['function Button() {}', '', 'function Other() {}', ''].join('\n'),
    );
    expect(await resolve('Button', [file], { ownerLine: 3 })).toMatchObject({ line: 1 });
  });

  it('returns null for duplicate declarations of the same name (ambiguous)', async () => {
    const file = write(
      'Button.tsx',
      ['function Button() {}', '', 'function Button() {}', ''].join('\n'),
    );
    expect(await resolve('Button', [file])).toBeNull();
    expect(await resolve('Button', [file], { ownerLine: 4 })).toBeNull();
  });

  it('returns null for memo/forwardRef wrappers (declaration name is not the component name)', async () => {
    const memo = write('Memo.tsx', MEMO_WRAPPED);
    const forwardRef = write('ForwardRef.tsx', FORWARD_REF_WRAPPED);
    expect(await resolve('Button', [memo])).toBeNull();
    expect(await resolve('Button', [forwardRef])).toBeNull();
  });

  it('returns null when there is no declaration', async () => {
    const file = write('Card.tsx', ['export function Card() {}', ''].join('\n'));
    expect(await resolve('Button', [file])).toBeNull();
  });

  it('ignores fake declarations inside comments, strings and template literals', async () => {
    const file = write('Button.tsx', FAKE_DECLARATIONS);
    expect(await resolve('Button', [file])).toBeNull();
  });

  it('returns null for a missing file and for files over the size limit', async () => {
    const missing = join(base, 'src', 'Missing.tsx');
    expect(await resolve('Button', [missing])).toBeNull();
    const file = write('Button.tsx', FUNCTION_DECL);
    expect(
      await resolveDefinitionLocation(
        { name: 'Button', candidateFiles: [file], source: 'debugSource' },
        nodeFsDeps,
        { maxFileBytes: 10 },
      ),
    ).toBeNull();
  });

  it('returns null for relative candidate paths (projectRoot 내부 절대경로 계약)', async () => {
    expect(await resolve('Button', ['src/Button.tsx'])).toBeNull();
  });

  it('adopts the only candidate file that declares the name', async () => {
    const noDecl = write('Card.tsx', ['export function Card() {}', ''].join('\n'));
    const button = write('Button.tsx', FUNCTION_DECL);
    expect(await resolve('Button', [noDecl, button])).toMatchObject({ file: button, line: 1 });
  });

  it('returns null when more than one candidate file matches (same-name files)', async () => {
    const first = write('ui/Button.tsx', FUNCTION_DECL);
    const second = write('web/Button.tsx', FUNCTION_DECL);
    expect(await resolve('Button', [first, second])).toBeNull();
  });

  it('returns null for an empty name or no candidates', async () => {
    const file = write('Button.tsx', FUNCTION_DECL);
    expect(await resolve('', [file])).toBeNull();
    expect(await resolve('Button', [])).toBeNull();
  });

  it('createDefinitionLocationResolver applies the same maxFileBytes option', async () => {
    const file = write('Button.tsx', FUNCTION_DECL);
    const resolver = createDefinitionLocationResolver(nodeFsDeps, { maxFileBytes: 100_000 });
    expect(
      await resolver({ name: 'Button', candidateFiles: [file], source: 'debugSource' }),
    ).toMatchObject({
      file,
      line: 1,
    });
    const tiny = createDefinitionLocationResolver(nodeFsDeps, { maxFileBytes: 10 });
    expect(
      await tiny({ name: 'Button', candidateFiles: [file], source: 'debugSource' }),
    ).toBeNull();
  });
});
