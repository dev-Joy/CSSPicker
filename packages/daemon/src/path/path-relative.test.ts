import { describe, expect, it } from 'vitest';
import { hasParentSegment, toPosixRelative } from './path-relative.js';

// spec §6.1.1·§6.6.6 · AC-05/E-07 — 저장 상대경로 정규화(Windows 드라이브·WSL UNC).
describe('toPosixRelative', () => {
  it('normalizes Windows drive paths to forward slashes (drive letter lowercased)', () => {
    expect(toPosixRelative('C:\\repo\\apps\\web', 'C:\\repo\\apps\\web\\src\\App.tsx')).toBe(
      'src/App.tsx',
    );
    expect(toPosixRelative('C:/repo', 'C:/repo/src/App.tsx')).toBe('src/App.tsx');
  });

  it('normalizes WSL UNC paths (wsl$ / wsl.localhost equivalence)', () => {
    expect(
      toPosixRelative(
        '\\\\wsl$\\Ubuntu\\home\\dev\\repo',
        '\\\\wsl$\\Ubuntu\\home\\dev\\repo\\apps\\web\\src\\App.tsx',
      ),
    ).toBe('apps/web/src/App.tsx');
    expect(
      toPosixRelative(
        '\\\\wsl.localhost\\Ubuntu\\home\\dev\\repo',
        '\\\\wsl$\\Ubuntu\\home\\dev\\repo\\src\\App.tsx',
      ),
    ).toBe('src/App.tsx');
  });

  it('never returns backslashes or a drive prefix', () => {
    const file = toPosixRelative('D:\\work\\repo', 'D:\\work\\repo\\src\\App.tsx');
    expect(file).not.toContain('\\');
    expect(file).not.toMatch(/^[A-Za-z]:/);
  });
});

describe('hasParentSegment', () => {
  it('detects parent segments with either separator', () => {
    expect(hasParentSegment('../outside.tsx')).toBe(true);
    expect(hasParentSegment('..\\outside.tsx')).toBe(true);
    expect(hasParentSegment('src/..hidden/App.tsx')).toBe(false);
    expect(hasParentSegment('src/App.tsx')).toBe(false);
  });
});
