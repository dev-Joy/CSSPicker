import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readFuzzConfig } from '../../../shared/src/testing/fuzz.js';
import { asRealPath, isWithinRoot } from './path-candidates.js';

// INT-20261206-145500 FR-2a — `isWithinRoot` 문자열 비교 계약 퍼징.
// 계약: 두 인자는 이미 realpath 결과이며, `..` 포함 입력은 해석 없이 `false`로 거부한다(FR-1).
// 그 외 계약 밖 입력(유니코드 정규화 등)은 후속 과제로 둔다(spec §9 R-4).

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
          isWithinRoot(asRealPath(a), asRealPath(b));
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
        expect(isWithinRoot(asRealPath(root), asRealPath(root))).toBe(true);
        expect(isWithinRoot(asRealPath(`${root}/${child}`), asRealPath(root))).toBe(true);
        expect(isWithinRoot(asRealPath(`${root}-evil/${child}`), asRealPath(root))).toBe(false);
        expect(isWithinRoot(asRealPath(`${root}-evil/../${child}`), asRealPath(root))).toBe(false);
        expect(
          isWithinRoot(asRealPath(`${root.replace(/\//g, '\\')}\\${child}`), asRealPath(root)),
        ).toBe(true);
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
        expect(isWithinRoot(asRealPath(upperPath), asRealPath(root))).toBe(true);
        expect(isWithinRoot(asRealPath(lowerPath), asRealPath(root))).toBe(true);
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
          expect(isWithinRoot(asRealPath(mixedPath), asRealPath(lowerRoot))).toBe(true);
        } else {
          expect(isWithinRoot(asRealPath(mixedPath), asRealPath(lowerRoot))).toBe(false);
        }
        expect(
          isWithinRoot(asRealPath(mixedPath), asRealPath(lowerRoot), { caseInsensitive: true }),
        ).toBe(true);
        expect(
          isWithinRoot(asRealPath(mixedPath), asRealPath(mixedRoot), { caseInsensitive: false }),
        ).toBe(true);
        expect(
          isWithinRoot(asRealPath(mixedPath), asRealPath(lowerRoot), { caseInsensitive: false }),
        ).toBe(false);
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('상위 세그먼트(..)를 거부한다 (FR-1 · AC-1)', () => {
    fc.assert(
      fc.property(SEGMENTS, SEGMENT, ([a, b], child) => {
        const root = `/${a}/${b}`;
        expect(isWithinRoot(asRealPath(`${root}/${child}/..`), asRealPath(root))).toBe(false);
        expect(isWithinRoot(asRealPath(`${root}/../${child}`), asRealPath(root))).toBe(false);
        expect(
          isWithinRoot(asRealPath(`${root.replace(/\//g, '\\')}\\..\\${child}`), asRealPath(root)),
        ).toBe(false);
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('.. 미포함 입력의 접두 판정은 불변이다 (FR-5)', () => {
    fc.assert(
      fc.property(SEGMENTS, SEGMENT, ([a, b], child) => {
        const root = `/${a}/${b}`;
        const opts = { caseInsensitive: false };
        expect(isWithinRoot(asRealPath(`${root}/${child}`), asRealPath(root), opts)).toBe(true);
        expect(isWithinRoot(asRealPath(`${root}/x/${child}`), asRealPath(root), opts)).toBe(true);
        expect(isWithinRoot(asRealPath(`${root}-evil/${child}`), asRealPath(root), opts)).toBe(
          false,
        );
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('고정 경로 회귀 케이스(접두사 유사·상위 탈출·UNC 경계)', () => {
    expect(isWithinRoot(asRealPath('/root/proj'), asRealPath('/root/proj'))).toBe(true);
    expect(isWithinRoot(asRealPath('/root/proj-evil/src/a.ts'), asRealPath('/root/proj'))).toBe(
      false,
    );
    expect(
      isWithinRoot(asRealPath('/root/proj-evil/../../root/proj-other'), asRealPath('/root/proj')),
    ).toBe(false);
    expect(
      isWithinRoot(
        asRealPath('\\\\wsl$\\Ubuntu\\home\\me\\a'),
        asRealPath('\\\\wsl$\\ubuntu\\home\\me'),
      ),
    ).toBe(true);
    expect(
      isWithinRoot(
        asRealPath('\\\\wsl$\\Ubuntu\\home\\other'),
        asRealPath('\\\\wsl$\\ubuntu\\home\\me'),
      ),
    ).toBe(false);
    expect(isWithinRoot(asRealPath(`${FIXED_DIR}2/x`), asRealPath(FIXED_DIR))).toBe(false);
    expect(isWithinRoot(asRealPath(''), asRealPath(''))).toBe(false);
  });
});
