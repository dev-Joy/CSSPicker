import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readFuzzConfig } from '../../../shared/src/testing/fuzz.js';
import { isWithinRoot } from './path-candidates.js';

// INT-20261206-145500 FR-2a — `isWithinRoot` 문자열 비교 계약 퍼징.
// 계약: 두 인자는 이미 realpath 결과라는 전제이며, realpath 를 거치지 않은 `..` 포함 입력은 계약 위반으로
// 결과가 정의되지 않는다(모듈 주석 :83). 따라서 접두사 유사 형제 디렉터리(`/proj-evil`)만 탈출로 단언하고,
// `..` 해석·NUL 거부 등 계약 밖 입력 하드닝은 후속 과제로 둔다(spec §9 R-4).

const { numRuns, seed } = readFuzzConfig();

console.log(`[fuzz] target=isWithinRoot runs=${numRuns} seed=${seed}`);

const ALNUM = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
const SEGMENT = fc
  .array(fc.constantFrom(...ALNUM), { minLength: 1, maxLength: 16 })
  .map((chars) => chars.join(''));
const SEGMENTS = fc.tuple(SEGMENT, SEGMENT);

const HOSTILE_PIECES = [
  '..',
  '.',
  '/',
  '\\',
  '//',
  '\\\\',
  '\u0000',
  '\u200B',
  '\u200F',
  '\uFEFF',
  '\u202E',
  '\u2066',
  '\t',
  '\n',
  '\r',
  ' ',
  '%2e%2e',
  '%2F',
  '/@fs/',
  'file://',
  'C:/',
  '\\\\wsl$\\',
  '\\\\?\\',
  '<script>',
  'é',
  '한',
  '𝕯',
];
const HOSTILE = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 40 }),
  fc.array(fc.constantFrom(...HOSTILE_PIECES), { maxLength: 6 }).map((parts) => parts.join('')),
);

const FIXED_DIR = '/root/proj';

describe('isWithinRoot property-based fuzzing', () => {
  it('hostile/random 유니코드 입력에서도 예외를 던지지 않는다 (①)', () => {
    fc.assert(
      fc.property(HOSTILE, HOSTILE, (a, b) => {
        try {
          isWithinRoot(a, b);
          return true;
        } catch {
          return false;
        }
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('자기참조·하위 포함·접두사 유사 탈출·구분자 등가를 지킨다 (②③④⑥)', () => {
    fc.assert(
      fc.property(SEGMENTS, SEGMENT, ([a, b], child) => {
        const root = `/${a}/${b}`;
        expect(isWithinRoot(root, root)).toBe(true);
        expect(isWithinRoot(`${root}/${child}`, root)).toBe(true);
        expect(isWithinRoot(`${root}-evil/${child}`, root)).toBe(false);
        expect(isWithinRoot(`${root}-evil/../${child}`, root)).toBe(false);
        expect(isWithinRoot(`${root.replace(/\//g, '\\')}\\${child}`, root)).toBe(true);
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('WSL UNC 는 distro 대소문자를 구분하지 않고 경계를 지킨다 (⑦)', () => {
    const distro = fc.constantFrom('Ubuntu', 'Debian', 'kali-linux', 'Alpine');
    fc.assert(
      fc.property(distro, fc.nat({ max: 9 }), (name, index) => {
        const child = `pkg${index}`;
        const root = `\\\\wsl$\\${name}\\home\\me`;
        const upperPath = `\\\\wsl$\\${name.toUpperCase()}\\home\\me\\${child}`;
        const lowerPath = `\\\\wsl$\\${name.toLowerCase()}\\home\\me\\${child}`;
        expect(isWithinRoot(upperPath, root)).toBe(true);
        expect(isWithinRoot(lowerPath, root)).toBe(true);
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('대소문자 무시는 플랫폼 규칙과 caseInsensitive 옵션을 따른다 (⑧)', () => {
    const caseSensitivePlatform = process.platform !== 'darwin' && process.platform !== 'win32';
    fc.assert(
      fc.property(SEGMENTS, SEGMENT, ([a, b], child) => {
        const lowerRoot = `/${a.toLowerCase()}/${b.toLowerCase()}`;
        const mixedPath = `/${a.toUpperCase()}/${b.toUpperCase()}/${child}`;
        const mixedRoot = `/${a.toUpperCase()}/${b.toUpperCase()}`;
        if (!caseSensitivePlatform) {
          expect(isWithinRoot(mixedPath, lowerRoot)).toBe(true);
        } else {
          expect(isWithinRoot(mixedPath, lowerRoot)).toBe(false);
        }
        expect(isWithinRoot(mixedPath, lowerRoot, { caseInsensitive: true })).toBe(true);
        expect(isWithinRoot(mixedPath, mixedRoot, { caseInsensitive: false })).toBe(true);
        expect(isWithinRoot(mixedPath, lowerRoot, { caseInsensitive: false })).toBe(false);
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('고정 경로 회귀 케이스(접두사 유사·상위 탈출·UNC 경계)', () => {
    expect(isWithinRoot('/root/proj', '/root/proj')).toBe(true);
    expect(isWithinRoot('/root/proj-evil/src/a.ts', '/root/proj')).toBe(false);
    expect(isWithinRoot('/root/proj-evil/../../root/proj-other', '/root/proj')).toBe(false);
    expect(isWithinRoot('\\\\wsl$\\Ubuntu\\home\\me\\a', '\\\\wsl$\\ubuntu\\home\\me')).toBe(true);
    expect(isWithinRoot('\\\\wsl$\\Ubuntu\\home\\other', '\\\\wsl$\\ubuntu\\home\\me')).toBe(false);
    expect(isWithinRoot(`${FIXED_DIR}2/x`, FIXED_DIR)).toBe(false);
    expect(isWithinRoot('', '')).toBe(false);
  });
});
