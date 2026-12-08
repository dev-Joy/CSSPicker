import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { readFuzzConfig } from '../../../shared/src/testing/fuzz';
import { CLONE_LIMITS, type SanitizedCloneNode } from './dom-clone-types';
import {
  parseAndSanitizeCloneBundle,
  sanitizeCloneNode,
  sanitizeCssDeclarations,
} from './dom-sanitizer';

// INT-20261206-005146 D-04 / INT-20261206-145500 FR-2d — 비신뢰 복제 DOM allowlist 정제 퍼징.
// 불변식: 예외 0건 · 멱등 · 크기 상한 · 위험 패턴/제어문자 잔존 0 · 태그·속성 형상.
// 생성기는 2단 고정 깊이(fc.letrec 미사용)로 폭주를 막는다.

const { numRuns, seed } = readFuzzConfig();

console.log(`[fuzz] target=dom-sanitizer runs=${numRuns} seed=${seed}`);

const TARGET_ORIGIN = 'https://app.example';
const STYLE_TABLE_LENGTH = 3;

const TAG = fc.constantFrom(
  'div',
  'span',
  'p',
  'a',
  'img',
  'input',
  'textarea',
  'select',
  'svg',
  'path',
  'linearGradient',
  'script',
  'iframe',
  'style',
  'object',
  'custom-el',
  'IMG',
);

const ATTR_KEY = fc.constantFrom(
  'class',
  'id',
  'onclick',
  'onerror',
  'srcdoc',
  'innerHTML',
  'href',
  'xlink:href',
  'src',
  'srcset',
  'style',
  'width',
  'height',
  'value',
  'placeholder',
  'type',
  'aria-label',
  'data-x',
  'viewBox',
  'fill',
  'transform',
  'contenteditable',
  'formaction',
);

const ATTR_VAL = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 80 }),
  fc.constantFrom(
    'javascript:alert(1)',
    'JaVaScRiPt:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'data:image/png;base64,AAAA',
    'https://app.example/a.png',
    'http://evil.example/x',
    '//evil.example/x',
    'expression(alert(1))',
    'url(javascript:1)',
    'translate(1px, 2px)',
    'rotate(30) scale(2)',
    'translate(1px);background:url(x)',
    'value\u0000\u200B\u202E',
  ),
);

const ATTRS = fc.dictionary(ATTR_KEY, ATTR_VAL, { maxKeys: 8 });

const TEXT_LEAF = fc.record({
  kind: fc.constant('text'),
  text: fc.oneof(
    fc.string({ unit: 'binary', maxLength: 120 }),
    fc.constantFrom(
      '\u0000\u0001\u007ftab\tnewline\n',
      '<script>alert(1)</script>',
      'arabic עברית',
    ),
  ),
});

const ELEMENT_LEAF = fc.record({
  kind: fc.constant('element'),
  tag: TAG,
  styleIdx: fc.integer({ min: 0, max: STYLE_TABLE_LENGTH - 1 }),
  attrs: fc.option(ATTRS, { nil: undefined }),
  children: fc.constant([]),
});

const NODE = fc.oneof(
  TEXT_LEAF,
  ELEMENT_LEAF,
  fc.record({
    kind: fc.constant('element'),
    tag: TAG,
    styleIdx: fc.integer({ min: 0, max: STYLE_TABLE_LENGTH - 1 }),
    attrs: fc.option(ATTRS, { nil: undefined }),
    children: fc.array(fc.oneof(TEXT_LEAF, ELEMENT_LEAF), { maxLength: 5 }),
  }),
);

const CSS_RAW = fc.oneof(
  fc.string({ unit: 'binary', maxLength: 120 }),
  fc
    .array(
      fc.constantFrom(
        'color:red',
        'padding: 4px',
        'display:grid;gap:2px',
        '@import url(evil.css)',
        'background:url(javascript:1)',
        'width: expression(alert(1))',
        'behavior: url(x.htc)',
        '-moz-binding: url(x.xml)',
        'content:"</style><script>alert(1)</script>"',
        'color:red||blue',
        'a{b:c}',
        'transform:translate(1px,2px)',
        '/* comment */',
        '\u0000\u001f\u007f',
        '\u200b\u202e',
        '\\41',
      ),
      { maxLength: 5 },
    )
    .map((parts) => parts.join(';')),
);

const BUNDLE = fc.record({
  schemaVersion: fc.constant(1),
  targetOrigin: fc.constant(TARGET_ORIGIN),
  styleTable: fc.array(CSS_RAW, { maxLength: 4 }),
  planes: fc.array(
    fc.record({
      nodeId: fc.oneof(
        fc.string({ minLength: 1, maxLength: 40 }),
        fc.string({ unit: 'binary', maxLength: 40 }),
      ),
      width: fc.double({ min: 0, max: 5_000, noNaN: true }),
      height: fc.double({ min: 0, max: 5_000, noNaN: true }),
      root: NODE,
    }),
    { maxLength: 3 },
  ),
  captureMs: fc.nat({ max: 1_000 }),
});

// oxlint-disable-next-line no-control-regex -- 제어문자 잔존 여부 판정이 목적
const CONTROL_CHARS_RE = /[\u0000-\u001f\u007f]/;
const CSS_DANGER_RE = /@import|expression\s*\(|url\s*\(|behavior\s*:|-moz-binding|<style|</i;
const URL_ATTR_RE = /^(?:javascript:|vbscript:|data:text\/html)/i;
// URL 값 속성(href·xlink:href·formaction)은 원격 URL 허용 목록이 없어 정제기가 값과 함께 drop 한다.
// 실측 계약(dom-sanitizer.ts `sanitizeElementAttrs`)이므로 남는 경우 위험 스킴 잔존 0을 단언한다.
const URL_VALUE_ATTRS: readonly string[] = ['href', 'xlink:href', 'formaction'];

const expectDroppedUrlAttr = (key: string, value: string): void => {
  if (!URL_VALUE_ATTRS.includes(key)) {
    return;
  }
  // drop 되지 않았다면 최소한 위험 스킴(javascript:·data:text/html 등)은 남지 않아야 한다(이중 방어).
  expect(value).not.toMatch(URL_ATTR_RE);
  expect.fail(`URL 값 속성 ${key} 가 정제 후에도 남았습니다(정제기 drop 계약 위반).`);
};

const collectAttrs = (node: SanitizedCloneNode): Array<readonly [string, string]> => {
  if (node.kind === 'text') {
    return [];
  }
  const out: Array<readonly [string, string]> = Object.entries(node.attrs ?? {});
  for (const child of node.children ?? []) {
    out.push(...collectAttrs(child));
  }
  return out;
};

const nodeDepth = (node: SanitizedCloneNode): number => {
  if (node.kind === 'text') {
    return 1;
  }
  return 1 + Math.max(0, ...(node.children ?? []).map((child) => nodeDepth(child)));
};

const nodeCount = (node: SanitizedCloneNode): number =>
  node.kind === 'text'
    ? 1
    : 1 + (node.children ?? []).reduce((sum, child) => sum + nodeCount(child), 0);

describe('dom-sanitizer property-based fuzzing', () => {
  it('비신뢰 임의 입력에서도 세 정제 함수가 예외를 던지지 않는다 (①)', () => {
    fc.assert(
      fc.property(fc.anything(), (raw) => {
        try {
          sanitizeCssDeclarations(raw as string);
          sanitizeCloneNode(raw, {
            targetOrigin: TARGET_ORIGIN,
            styleTableLength: STYLE_TABLE_LENGTH,
          });
          parseAndSanitizeCloneBundle(raw);
          parseAndSanitizeCloneBundle(raw, TARGET_ORIGIN);
          return true;
        } catch {
          return false;
        }
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('CSS 선언 정제는 멱등이고 위험 패턴·제어문자·백슬래시를 남기지 않는다 (②④⑤)', () => {
    fc.assert(
      fc.property(CSS_RAW, (raw) => {
        const once = sanitizeCssDeclarations(raw);
        expect(sanitizeCssDeclarations(once)).toBe(once);
        expect(once.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_STYLE_ENTRY_LEN);
        expect(once).not.toMatch(CSS_DANGER_RE);
        expect(once).not.toContain('\\');
        expect(once).not.toMatch(CONTROL_CHARS_RE);
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('복제 번들 정제는 멱등이고 크기·구조 상한과 allowlist 형상을 지킨다 (②③⑥)', () => {
    fc.assert(
      fc.property(BUNDLE, (raw) => {
        const bundle = parseAndSanitizeCloneBundle(raw);
        if (bundle === null) {
          return true;
        }
        expect(parseAndSanitizeCloneBundle(bundle)).toStrictEqual(bundle);

        expect(bundle.styleTable.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_STYLE_TABLE);
        expect(bundle.planes.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_PLANES);
        expect(bundle.byteLength).toBeLessThanOrEqual(CLONE_LIMITS.MAX_BUNDLE_BYTES);

        for (const entry of bundle.styleTable) {
          expect(entry.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_STYLE_ENTRY_LEN);
          expect(entry).not.toMatch(CSS_DANGER_RE);
          expect(entry).not.toMatch(CONTROL_CHARS_RE);
        }

        const serialized = JSON.stringify(bundle.planes);
        expect(serialized).not.toMatch(CONTROL_CHARS_RE);
        // 주의: 텍스트 노드·aria-label 등 속성값은 임의 문자열을 보존하는 것이 계약이므로
        // 직렬화 문자열 전체에서 `<script`/`javascript:` 를 찾지 않는다(거짓 불변식).
        // 위험 표면은 태그명·이벤트/URL 속성 키·src 값으로만 검사한다(아래).

        for (const plane of bundle.planes) {
          expect(plane.nodeId).not.toMatch(CONTROL_CHARS_RE);
          if (plane.root === undefined) {
            continue;
          }
          expect(nodeCount(plane.root)).toBeLessThanOrEqual(CLONE_LIMITS.MAX_PLANE_NODES);
          expect(nodeDepth(plane.root)).toBeLessThanOrEqual(CLONE_LIMITS.MAX_PLANE_DEPTH);
          const stack: SanitizedCloneNode[] = [plane.root];
          while (stack.length > 0) {
            const node = stack.pop();
            if (node === undefined) {
              break;
            }
            if (node.kind === 'text') {
              expect(node.text.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_TEXT_LEN);
              continue;
            }
            expect(node.tag).toMatch(/^[a-z][a-z0-9]*$/);
            expect(node.tag).not.toMatch(
              /^(?:script|iframe|style|object|embed|link|meta|base|form)$/,
            );
            const attrs = Object.entries(node.attrs ?? {});
            expect(attrs.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_ATTRS_PER_NODE + 2);
            for (const [key, value] of attrs) {
              expect(key).not.toMatch(/^on/);
              expect(key).not.toBe('srcdoc');
              expect(key).not.toBe('innerHTML');
              expectDroppedUrlAttr(key, value);
              if (key !== 'viewBox') {
                expect(key).toBe(key.toLowerCase());
              }
              if (key === 'src') {
                expect(value).not.toMatch(URL_ATTR_RE);
              }
            }
            stack.push(...(node.children ?? []));
          }
        }
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });

  it('단일 노드 정제도 멱등이고 제어문자·위험 태그를 남기지 않는다 (②⑤⑥)', () => {
    fc.assert(
      fc.property(NODE, (raw) => {
        const node = sanitizeCloneNode(raw, {
          targetOrigin: TARGET_ORIGIN,
          styleTableLength: STYLE_TABLE_LENGTH,
        });
        if (node === null) {
          return true;
        }
        expect(
          sanitizeCloneNode(node, {
            targetOrigin: TARGET_ORIGIN,
            styleTableLength: STYLE_TABLE_LENGTH,
          }),
        ).toStrictEqual(node);
        const attrs = collectAttrs(node);
        expect(JSON.stringify(node)).not.toMatch(CONTROL_CHARS_RE);
        expect(node.kind !== 'element' || /^[a-z][a-z0-9]*$/.test(node.tag)).toBe(true);
        for (const [key, value] of attrs) {
          expect(key).not.toMatch(/^on/);
          expect(key).not.toBe('srcdoc');
          expectDroppedUrlAttr(key, value);
          if (key === 'src') {
            expect(value).not.toMatch(URL_ATTR_RE);
          }
        }
        return true;
      }),
      { numRuns, seed, verbose: true },
    );
  });
});
