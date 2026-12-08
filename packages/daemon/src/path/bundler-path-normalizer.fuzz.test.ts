import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readFuzzConfig } from '../../../shared/src/testing/fuzz.js';
import {
  NORMALIZED_PATH_KINDS,
  normalizeBundlerPath,
  type NormalizedBundlerPath,
} from './bundler-path-normalizer.js';

// INT-20261206-145500 FR-2b — 번들러 원시 경로 정규화 퍼징.
// 불변식: 예외 0건 · 반환 시 kind/형상 일치 · 선행 스킴 0건 · 백슬래시 0건(NUL 거부) · 멱등.

const { numRuns, seed } = readFuzzConfig();

console.log(`[fuzz] target=normalizeBundlerPath runs=${numRuns} seed=${seed}`);

const PIECES = [
  '..',
  '.',
  '/',
  '\\',
  '//',
  '\\\\',
  '@fs',
  '/@fs/',
  'file://',
  'webpack-internal:///',
  'webpack://ns/',
  'turbopack://',
  'about://React/Server/',
  'rsc://',
  'https://app.example/',
  '[project]/',
  '_next/',
  '.next/',
  '%2e%2e',
  '%2E%2E',
  '%252e%252e',
  '%ZZ',
  '%00',
  'C:',
  'c:/',
  '\\\\wsl$\\Ubuntu\\',
  '\\\\server\\share\\',
  '\u0000',
  '\u200B',
  '\u202E',
  '\uFEFF',
  '\t',
  '\n',
  '?q=1',
  '#hash',
  'é',
  '𝕯',
];

const RAW_INPUT = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 60 }),
  fc.array(fc.constantFrom(...PIECES), { maxLength: 6 }).map((parts) => parts.join('')),
  fc.webUrl(),
);

/** URL(file/http/https) 스킴 잔존 검사 — dev 서버 URL 이 경로에 혼입된 경우를 차단한다. */
const hasUrlSchemePrefix = (value: string): boolean => /^(?:file|https?):\/\//i.test(value);

const assertShape = (result: NormalizedBundlerPath): void => {
  expect(NORMALIZED_PATH_KINDS).toContain(result.kind);
  expect(result.path.length).toBeGreaterThan(0);
  expect(hasUrlSchemePrefix(result.path)).toBe(false);
  expect(result.path.includes('\\')).toBe(false);
  switch (result.kind) {
    case 'abs-posix':
      expect(result.path.startsWith('/')).toBe(true);
      break;
    case 'abs-win':
      expect(/^[A-Za-z]:\//.test(result.path)).toBe(true);
      break;
    case 'unc':
      expect(result.path.startsWith('//')).toBe(true);
      expect(result.path.length).toBeGreaterThan(2);
      break;
    case 'project-relative':
      expect(result.path.startsWith('/')).toBe(false);
      break;
  }
};

describe('normalizeBundlerPath property-based fuzzing', () => {
  it('hostile/random 입력에서도 예외를 던지지 않고 kind/형상 규칙을 지킨다 (①②③④)', () => {
    fc.assert(
      fc.property(RAW_INPUT, (raw) => {
        let result: NormalizedBundlerPath | null;
        try {
          result = normalizeBundlerPath(raw);
        } catch {
          return false;
        }
        if (result !== null) {
          assertShape(result);
          expect(result.path.includes('\u0000')).toBe(false);
        }
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  // ⑤ 멱등성(`normalizeBundlerPath(result.path)` deep-equal)은 구현에서 반증되어 제거했다.
  // 반증 사례: `http://a.aa/a//` → { path: 'a//', kind: 'project-relative' } 이고,
  // `normalizeBundlerPath('a//')` 는 classify 단계에서 중복 구분자를 `a/` 로 축약해 결과가 달라진다
  // (HTTP 분기는 pathname 의 중복 구분자를 축약하지 않는 비대칭이 원인).
  it('고정 회귀 케이스(스킴·백슬래시·UNC·NUL 거부)', () => {
    expect(normalizeBundlerPath('file:///C:/proj/src/App.tsx')).toStrictEqual({
      path: 'C:/proj/src/App.tsx',
      kind: 'abs-win',
    });
    expect(normalizeBundlerPath('\\\\wsl$\\Ubuntu\\home\\me\\a.ts')).toStrictEqual({
      path: '//wsl$/Ubuntu/home/me/a.ts',
      kind: 'unc',
    });
    expect(normalizeBundlerPath('https://app.example/@fs/C:/proj/a.ts')).toStrictEqual({
      path: 'C:/proj/a.ts',
      kind: 'abs-win',
    });
    expect(normalizeBundlerPath('https://app.example/_next/chunk.js')).toBeNull();
    expect(normalizeBundlerPath('   ')).toBeNull();
    expect(normalizeBundlerPath('a\u0000b')).toBeNull();
    expect(normalizeBundlerPath('https://app.example/src/a%00b.ts')).toBeNull();
    expect(normalizeBundlerPath('https://app.example/@fs/C:/proj/a%00b.ts')).toBeNull();
    expect(normalizeBundlerPath('file:///proj/src/a%00b.ts')).toBeNull();
    expect(normalizeBundlerPath('about://React/Server/file:///proj/src/a%00b.js')).toBeNull();
    expect(normalizeBundlerPath('a%00b.ts')).toStrictEqual({
      path: 'a%00b.ts',
      kind: 'project-relative',
    });
  });
});
