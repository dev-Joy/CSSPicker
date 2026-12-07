import { isAbsolute } from 'node:path';
import {
  ANCHOR_MAX_FILE_BYTES,
  type ChangeWarning,
  type SourceLocation,
  type SourceResolution,
} from '@csspicker/shared';
import { createFileContentCache, type FileContentCache } from '../cache/file-content-cache.js';
import { maskCode, type AnchorFs } from './code-anchor-verifier.js';

// spec §6.6.6 · FR-15 · AC-14 · E-30 — ComponentNode.definitionLocation 산출.
// 후보 파일(realpath 검증 완료 projectRoot 내부 절대경로)에서 컴포넌트 선언(`function <name>`·
// `const|let <name> =`·`class <name>`)을 찾는다. 비코드 영역은 §6.6.4 스캐너(maskCode)를 재사용한다.
// 추측 금지: 유일 선언 1건만 채택하고, 0건·복수·HOC 래핑·파일 미존재·5MB 초과는 null(크래시 금지).

export type DefinitionLocationInput = {
  readonly name: string;
  /** realpath 검증 완료 projectRoot 내부 절대경로. */
  readonly candidateFiles: readonly string[];
  /** 소유 요소 좌표(있으면 그 줄 위쪽의 최근접 선언을 우선한다). */
  readonly ownerLine?: number;
  /** 원 좌표 source 계승. */
  readonly source: SourceResolution;
};

export type DefinitionLocationResolverOptions = {
  /** 테스트용 상한 재정의(기본 ANCHOR_MAX_FILE_BYTES = 5MB). */
  readonly maxFileBytes?: number;
  /** 공유 파일 내용·maskCode 캐시. 생략 시 1회용 캐시를 사용한다. */
  readonly files?: FileContentCache;
};

export const DEFINITION_LOCATION_UNRESOLVED_WARNING: ChangeWarning = Object.freeze({
  code: 'definition-location-unresolved',
  message: 'component declaration location could not be resolved; scope component/slot must skip',
});

type Declaration = { readonly line: number; readonly column: number };

type ScanOutcome =
  | { readonly kind: 'declaration'; readonly line: number; readonly column: number }
  | { readonly kind: 'none' }
  | { readonly kind: 'unreadable' };

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** `function <name>`·`class <name>`·`const|let <name> =`(spec §6.6.6-3). `export default function <name>` 포함. */
const declarationPattern = (name: string): RegExp => {
  const escaped = escapeRegExp(name);
  return new RegExp(
    `(?<![\\w$])(?:function|class)[ \\t\\r\\n]+${escaped}(?![\\w$])` +
      `|(?<![\\w$])(?:const|let)[ \\t\\r\\n]+${escaped}[ \\t\\r\\n]*=`,
    'g',
  );
};

const namePattern = (name: string): RegExp =>
  new RegExp(`(?<![\\w$])${escapeRegExp(name)}(?![\\w$])`, 'g');

/** `memo(`·`forwardRef(` 래핑은 선언명이 컴포넌트명과 일치하지 않을 수 있어 확정하지 않는다(E-30). */
const HOC_WRAPPER = /(?<![\w$])(?:memo|forwardRef)[ \t\r\n]*\(/;

const countMatches = (line: string, pattern: RegExp): number =>
  (line.match(new RegExp(pattern.source, 'g')) ?? []).length;

/** 마스킹된 본문에서 선언 후보를 수집한다(주석·문자열 안의 가짜 선언은 maskCode 가 제거). */
const findDeclarations = (masked: string, name: string): Declaration[] => {
  const pattern = declarationPattern(name);
  const linePattern = namePattern(name);
  const declarations: Declaration[] = [];
  let line = 1;
  let lineStart = 0;
  let scannedTo = 0;
  for (const match of masked.matchAll(pattern)) {
    const index = match.index ?? 0;
    for (; scannedTo < index; scannedTo += 1) {
      if (masked[scannedTo] === '\n') {
        line += 1;
        lineStart = scannedTo + 1;
      }
    }
    let lineEnd = masked.indexOf('\n', index);
    if (lineEnd < 0) {
      lineEnd = masked.length;
    }
    const lineText = masked.slice(lineStart, lineEnd);
    // 같은 선언 줄에 name 이 정확히 1회만 등장해야 유일 선언이다(§6.6.6-4).
    if (countMatches(lineText, linePattern) !== 1) {
      continue;
    }
    // HOC 래핑(memo/forwardRef)은 선언명이 컴포넌트 정의명과 다를 수 있으므로 확정하지 않는다.
    if (HOC_WRAPPER.test(lineText)) {
      continue;
    }
    declarations.push({ line, column: index - lineStart + 1 });
  }
  return declarations;
};

/**
 * ownerLine 이 있으면 그 줄까지 위로 탐색해 남은 선언이 정확히 1건일 때만 채택한다.
 * 위쪽에 없으면 파일 위→아래 순서의 유일 선언을 채택하고, 복수면 null(추측 금지).
 */
const selectDeclaration = (
  declarations: readonly Declaration[],
  ownerLine: number | undefined,
): Declaration | null => {
  if (declarations.length === 0) {
    return null;
  }
  if (ownerLine !== undefined && Number.isInteger(ownerLine) && ownerLine >= 1) {
    const above = declarations.filter((declaration) => declaration.line <= ownerLine);
    if (above.length > 0) {
      return above.length === 1 ? (above[0] ?? null) : null;
    }
  }
  return declarations.length === 1 ? (declarations[0] ?? null) : null;
};

const scanCandidate = async (
  files: FileContentCache,
  file: string,
  name: string,
  ownerLine: number | undefined,
): Promise<ScanOutcome> => {
  if (!isAbsolute(file)) {
    return { kind: 'unreadable' };
  }
  const scanned = await files.get(file);
  if (scanned.kind !== 'ok') {
    return { kind: 'unreadable' };
  }
  const selected = selectDeclaration(findDeclarations(scanned.masked, name), ownerLine);
  return selected === null
    ? { kind: 'none' }
    : { kind: 'declaration', line: selected.line, column: selected.column };
};

/**
 * spec §6.6.6-4 판정 — 후보 파일 중 유일하게 선언이 확정되는 파일 1개만 채택한다.
 * 파일 미존재·5MB 초과 후보가 하나라도 있으면 검증 불가로 보고 null(크래시 금지).
 */
export const resolveDefinitionLocation = async (
  input: DefinitionLocationInput,
  fs: AnchorFs,
  options: DefinitionLocationResolverOptions = {},
): Promise<SourceLocation | null> => {
  const name = input.name.trim();
  if (name === '' || input.candidateFiles.length === 0) {
    return null;
  }
  const maxFileBytes = options.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES;
  const files = options.files ?? createFileContentCache({ fs, mask: maskCode, maxFileBytes });
  const matches: { readonly file: string; readonly line: number; readonly column: number }[] = [];
  for (const file of input.candidateFiles) {
    const outcome = await scanCandidate(files, file, name, input.ownerLine);
    if (outcome.kind === 'unreadable') {
      return null;
    }
    if (outcome.kind === 'declaration') {
      matches.push({ file, line: outcome.line, column: outcome.column });
    }
  }
  if (matches.length !== 1) {
    return null;
  }
  const only = matches[0];
  if (only === undefined) {
    return null;
  }
  return { file: only.file, line: only.line, column: only.column, source: input.source };
};

export const createDefinitionLocationResolver =
  (fs: AnchorFs, options: DefinitionLocationResolverOptions = {}) =>
  (input: DefinitionLocationInput): Promise<SourceLocation | null> => {
    const files =
      options.files ??
      createFileContentCache({
        fs,
        mask: maskCode,
        maxFileBytes: options.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES,
      });
    return resolveDefinitionLocation(input, fs, { ...options, files });
  };
