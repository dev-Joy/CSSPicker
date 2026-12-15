import { parse } from '@babel/parser';
import _traverse from '@babel/traverse';
import { formatSourceLocation, isSafeRelativeSourcePath } from '@csspicker/shared';
import MagicString, { type SourceMap } from 'magic-string';

type TraverseFn = typeof _traverse.default;

// Node 22 ESM 환경에서 CJS default export 래핑 차이를 안전하게 정규화한다.
const traverse: TraverseFn =
  typeof _traverse === 'function' ? (_traverse as unknown as TraverseFn) : _traverse.default;

const INTRINSIC_TAG_RE = /^[a-z]/;
const DEFAULT_ATTRIBUTE_NAME = 'data-source';

export interface TransformJsxOptions {
  /** 프로젝트 루트 기준 POSIX 상대 경로 */
  readonly relPath: string;
  /** 주입할 HTML 속성명 (기본값: 'data-source') */
  readonly attributeName?: string;
}

export interface TransformJsxResult {
  readonly code: string;
  readonly map: SourceMap;
}

/**
 * `.tsx`/`.jsx` 소스 코드의 내장 DOM JSX 여는 태그에 `data-source="<relPath>:<line>:<column>"` 속성을
 * 메모리 상에서 주입한다. 변경이 없거나 경로/문법이 유효하지 않으면 `null`을 반환한다.
 */
export function transformJsxWithDataSource(
  code: string,
  options: TransformJsxOptions,
): TransformJsxResult | null {
  if (!isSafeRelativeSourcePath(options.relPath)) {
    return null;
  }

  const normalizedRelPath = options.relPath.replace(/\\/g, '/');
  const attributeName = options.attributeName ?? DEFAULT_ATTRIBUTE_NAME;

  let ast: ReturnType<typeof parse>;
  try {
    ast = parse(code, {
      sourceType: 'module',
      plugins: ['jsx', 'typescript'],
    });
  } catch {
    return null;
  }

  const s = new MagicString(code);
  let mutated = false;

  traverse(ast, {
    JSXOpeningElement(path) {
      const { node } = path;
      // Fragment / React.Fragment / 커스텀 컴포넌트는 제외하고 내장 소문자 DOM 태그만 주입한다.
      if (node.name.type !== 'JSXIdentifier' || !INTRINSIC_TAG_RE.test(node.name.name)) {
        return;
      }

      const hasExisting = node.attributes.some(
        (attr) =>
          attr.type === 'JSXAttribute' &&
          attr.name.type === 'JSXIdentifier' &&
          attr.name.name === attributeName,
      );
      if (hasExisting) {
        return;
      }

      if (node.loc == null || node.name.end == null) {
        return;
      }

      const line = node.loc.start.line;
      const column = node.loc.start.column + 1;
      const value = formatSourceLocation({ file: normalizedRelPath, line, column });
      s.appendLeft(node.name.end, ` ${attributeName}=${JSON.stringify(value)}`);
      mutated = true;
    },
  });

  if (!mutated) {
    return null;
  }

  return {
    code: s.toString(),
    map: s.generateMap({ hires: true }),
  };
}
