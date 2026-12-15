import { describe, expect, it } from 'vitest';
import { transformJsxWithDataSource } from './transform-jsx.js';

describe('transformJsxWithDataSource', () => {
  it('injects 1-based line and column data-source attributes into intrinsic DOM tags', () => {
    const code = [
      'export function App() {',
      '  return (',
      '    <div className="card">',
      '      <button type="button">Save</button>',
      '    </div>',
      '  );',
      '}',
    ].join('\n');

    const result = transformJsxWithDataSource(code, { relPath: 'src/App.tsx' });
    expect(result).not.toBeNull();
    expect(result?.code).toContain('<div data-source="src/App.tsx:3:5" className="card">');
    expect(result?.code).toContain(
      '<button data-source="src/App.tsx:4:7" type="button">Save</button>',
    );
    expect(result?.map.version).toBe(3);
    expect(typeof result?.map.mappings).toBe('string');
    expect(result?.map.mappings.length).toBeGreaterThan(0);
  });

  it('handles self-closing intrinsic tags and normalizes Windows backslashes', () => {
    const code = 'export const Field = () => <input type="text" />;';
    const result = transformJsxWithDataSource(code, { relPath: 'src\\components\\Field.tsx' });

    expect(result).not.toBeNull();
    expect(result?.code).toBe(
      'export const Field = () => <input data-source="src/components/Field.tsx:1:28" type="text" />;',
    );
  });

  it('skips Fragment, React.Fragment, shorthand <>, custom components, and existing data-source', () => {
    const code = [
      'import React, { Fragment } from "react";',
      'export function Demo() {',
      '  return (',
      '    <>',
      '      <Fragment>',
      '        <React.Fragment>',
      '          <MyButton label="ok" />',
      '          <UI.Card />',
      '          <span data-source="manual/path.tsx:1:1">kept</span>',
      '          <p>injected</p>',
      '        </React.Fragment>',
      '      </Fragment>',
      '    </>',
      '  );',
      '}',
    ].join('\n');

    const result = transformJsxWithDataSource(code, { relPath: 'src/Demo.tsx' });
    expect(result).not.toBeNull();
    const out = result?.code ?? '';

    expect(out).not.toContain('<Fragment data-source=');
    expect(out).not.toContain('<React.Fragment data-source=');
    expect(out).not.toContain('<MyButton data-source=');
    expect(out).not.toContain('<UI.Card data-source=');
    expect(out).toContain('<span data-source="manual/path.tsx:1:1">kept</span>');
    expect(out.match(/data-source=/g)?.length).toBe(2);
    expect(out).toContain('<p data-source="src/Demo.tsx:10:11">injected</p>');
  });

  it('supports custom attributeName option', () => {
    const code = 'export const Box = () => <section />;';
    const result = transformJsxWithDataSource(code, {
      relPath: 'src/Box.jsx',
      attributeName: 'data-csspicker-src',
    });

    expect(result?.code).toBe(
      'export const Box = () => <section data-csspicker-src="src/Box.jsx:1:26" />;',
    );
  });

  it('returns null when no intrinsic JSX elements are mutated', () => {
    const onlyCustom = 'export const Wrap = () => <><MyComponent /></>;';
    expect(transformJsxWithDataSource(onlyCustom, { relPath: 'src/Wrap.tsx' })).toBeNull();

    const plainTs = 'export const add = (a: number, b: number) => a + b;';
    expect(transformJsxWithDataSource(plainTs, { relPath: 'src/math.tsx' })).toBeNull();
  });

  it('returns null on unsafe relPath values (path traversal, absolute, NUL, empty)', () => {
    const code = 'export const A = () => <div />;';
    expect(transformJsxWithDataSource(code, { relPath: '' })).toBeNull();
    expect(transformJsxWithDataSource(code, { relPath: '../outside/A.tsx' })).toBeNull();
    expect(transformJsxWithDataSource(code, { relPath: 'src/../../etc/passwd' })).toBeNull();
    expect(transformJsxWithDataSource(code, { relPath: '/abs/path/A.tsx' })).toBeNull();
    expect(transformJsxWithDataSource(code, { relPath: 'C:\\repo\\A.tsx' })).toBeNull();
    expect(transformJsxWithDataSource(code, { relPath: 'src/A\u0000.tsx' })).toBeNull();
  });

  it('returns null without throwing on syntax errors in incomplete files', () => {
    const broken = 'export function Broken() { return <div className={; }';
    expect(() => transformJsxWithDataSource(broken, { relPath: 'src/Broken.tsx' })).not.toThrow();
    expect(transformJsxWithDataSource(broken, { relPath: 'src/Broken.tsx' })).toBeNull();
  });
});
