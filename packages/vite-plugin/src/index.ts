import path from 'node:path';
import { isSafeRelativeSourcePath } from '@csspicker/shared';
import type { Plugin } from 'vite';
import {
  transformJsxWithDataSource,
  type TransformJsxOptions,
  type TransformJsxResult,
} from './transform-jsx.js';

export { transformJsxWithDataSource, type TransformJsxOptions, type TransformJsxResult };

const DEFAULT_EXTENSIONS: readonly string[] = ['.tsx', '.jsx'];
const DEFAULT_EXCLUDE: readonly (string | RegExp)[] = [/node_modules/];
const DEFAULT_ATTRIBUTE_NAME = 'data-source';

export interface CsspickerDataSourceOptions {
  /** 주입할 HTML 속성명 (기본값: 'data-source') */
  attributeName?: string;
  /** 변환 제외 경로 패턴 (기본값: [/node_modules/]) */
  exclude?: readonly (string | RegExp)[];
  /** 추가 허용 확장자 (기본값: ['.tsx', '.jsx']) */
  extensions?: readonly string[];
}

const isExcluded = (filePath: string, patterns: readonly (string | RegExp)[]): boolean =>
  patterns.some((pattern) =>
    typeof pattern === 'string' ? filePath.includes(pattern) : pattern.test(filePath),
  );

/**
 * Vite 개발 서버 전용(`apply: 'serve'`, `enforce: 'pre'`) `data-source` 속성 주입 플러그인.
 * 원본 파일을 수정하지 않고 메모리 변환 단계에서 내장 JSX 태그에 `<relPath>:<line>:<column>`을 기록한다.
 */
export function csspickerDataSourcePlugin(options: CsspickerDataSourceOptions = {}): Plugin {
  const attributeName = options.attributeName ?? DEFAULT_ATTRIBUTE_NAME;
  const exclude = options.exclude ?? DEFAULT_EXCLUDE;
  const extensions = options.extensions ?? DEFAULT_EXTENSIONS;
  let root: string | null = null;

  return {
    name: 'csspicker:data-source',
    apply: 'serve',
    enforce: 'pre',
    configResolved(config) {
      root = config.root;
    },
    transform(code, id) {
      if (root === null) {
        return null;
      }

      const cleanId = id.replace(/[?#].*$/, '');
      if (isExcluded(cleanId, exclude)) {
        return null;
      }
      if (!extensions.some((ext) => cleanId.endsWith(ext))) {
        return null;
      }

      const relPath = path.relative(root, cleanId).replace(/\\/g, '/');
      if (path.isAbsolute(relPath) || !isSafeRelativeSourcePath(relPath)) {
        return null;
      }

      return transformJsxWithDataSource(code, { relPath, attributeName });
    },
  };
}
