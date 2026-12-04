import { relative } from 'node:path';
import {
  ANCHOR_MAX_FILE_BYTES,
  ANCHOR_WINDOW,
  type CodeFingerprint,
  type SourceAnchorVerification,
  type SourceLocation,
  type VerificationReason,
} from '@csspicker/shared';
import type { FsDeps } from '../fs-deps.js';
import { canonicalizeWslUnc } from '../path/path-candidates.js';
import type { AnchorVerifier, AnchorVerifierInput } from '../pipeline/change-pipeline.js';

// spec §6.6.4 · FR-12 · E-10~E-14 — 코드 앵커 confidence 판정.
// 슬라이스 [max(1, line-5), min(totalLines, line+5)] 에서 지문(jsxTagHint·staticClassTokens·textSnippet,
// ownerComponentName 선언 컨텍스트)을 대조한다. 추측 금지: 유일하지 않으면 ambiguous.
// 일치 단위: jsxTagHint 가 있으면 여는 태그 `<Tag` 줄을 앵커로 삼고 그 요소의 닫힘(`</Tag`·`/>`)까지를 문맥으로
// staticClassTokens(1개 이상)·textSnippet(공백 정규화 부분 문자열)을 대조한다. 없으면 줄 단위로 대조한다.

export type AnchorFs = Pick<FsDeps, 'readFileSync' | 'statSync'>;

export type VerifyAnchorInput = AnchorVerifierInput & {
  readonly fs: AnchorFs;
  /** 테스트용 상한 재정의(기본 ANCHOR_MAX_FILE_BYTES = 5MB). */
  readonly maxFileBytes?: number;
};

/** 여러 줄 JSX 의 여는 태그~닫는 지점까지 대조 문맥으로 보는 최대 줄 수(앵커 줄 포함 이후). */
const ELEMENT_CONTEXT_LINES = 10;

type Criteria = {
  readonly tag?: RegExp;
  readonly tagClose?: RegExp;
  readonly classTokens: readonly RegExp[];
  readonly text?: string;
  readonly owner?: string;
};

type Match = { readonly line: number; readonly column: number };

type FileOutcome =
  | { readonly kind: 'error'; readonly reason: VerificationReason }
  | { readonly kind: 'scanned'; readonly file: string; readonly matches: readonly Match[] };

const escapeRegExp = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const normalizeWhitespace = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** className 토큰 경계(공백·따옴표·중괄호·괄호·쉼표) 기준 전체 일치. */
const classTokenPattern = (token: string): RegExp =>
  new RegExp(`(?<![^\\s"'\`{}(),])${escapeRegExp(token)}(?![^\\s"'\`{}(),])`);

/** 주석·문자열/템플릿 리터럴을 공백으로 마스킹해 선언 컨텍스트만 남긴다(§6.6.4 owner 선언 컨텍스트). */
const maskNonCode = (content: string): string =>
  content
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/'(?:[^'\\\n]|\\.)*'/g, ' ')
    .replace(/"(?:[^"\\\n]|\\.)*"/g, ' ')
    .replace(/`(?:[^`\\]|\\.)*`/g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');

/**
 * ownerComponentName 이 컴포넌트·함수·클래스 선언 컨텍스트에서 확인되는지 판정한다(§6.6.4).
 * 주석·문자열·import 등 비선언 등장은 대조 신호에서 배제한다.
 */
const declaresOwner = (content: string, owner: string): boolean => {
  const code = maskNonCode(content);
  const name = escapeRegExp(owner);
  return (
    new RegExp(`\\b(?:function|class)\\s+${name}(?![\\w$])`).test(code) ||
    new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*[=:]`).test(code)
  );
};

const buildCriteria = (fingerprint: CodeFingerprint | undefined): Criteria => {
  const tag = fingerprint?.jsxTagHint?.trim();
  const text =
    fingerprint?.textSnippet === undefined ? '' : normalizeWhitespace(fingerprint.textSnippet);
  const owner = fingerprint?.ownerComponentName?.trim();
  return {
    ...(tag === undefined || tag === ''
      ? {}
      : {
          tag: new RegExp(`<${escapeRegExp(tag)}(?![\\w$.:-])`),
          tagClose: new RegExp(`</${escapeRegExp(tag)}(?![\\w$.:-])|/>`),
        }),
    classTokens: (fingerprint?.staticClassTokens ?? [])
      .map((token) => token.trim())
      .filter((token) => token !== '')
      .map(classTokenPattern),
    ...(text === '' ? {} : { text }),
    ...(owner === undefined || owner === '' ? {} : { owner }),
  };
};

/** staticClassTokens·textSnippet 모두 비면 jsxTagHint 만으로는 유일 식별이 보장되지 않는다(E-12). */
const isWeakFingerprint = (criteria: Criteria): boolean =>
  criteria.classTokens.length === 0 && criteria.text === undefined;

const splitLines = (content: string): string[] => {
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
};

/** 앵커 줄(1-based) 기준 대조 문맥 — 태그 지정 시 닫힘(`</Tag`·`/>`)까지, 최대 ELEMENT_CONTEXT_LINES. */
const contextAt = (lines: readonly string[], lineNo: number, criteria: Criteria): string => {
  if (criteria.tag === undefined) {
    return lines[lineNo - 1] ?? '';
  }
  const parts: string[] = [];
  const last = Math.min(lines.length, lineNo + ELEMENT_CONTEXT_LINES);
  for (let index = lineNo; index <= last; index += 1) {
    const line = lines[index - 1] ?? '';
    parts.push(line);
    if (criteria.tagClose?.test(line) === true) {
      break;
    }
  }
  return parts.join('\n');
};

const firstContentColumn = (line: string): number => {
  const index = line.search(/\S/);
  return index < 0 ? 1 : index + 1;
};

const lineMatches = (
  lines: readonly string[],
  lineNo: number,
  criteria: Criteria,
): Match | null => {
  const line = lines[lineNo - 1] ?? '';
  let column = firstContentColumn(line);
  if (criteria.tag !== undefined) {
    const index = line.search(criteria.tag);
    if (index < 0) {
      return null;
    }
    column = index + 1;
  }
  const context = contextAt(lines, lineNo, criteria);
  if (
    criteria.classTokens.length > 0 &&
    !criteria.classTokens.some((pattern) => pattern.test(context))
  ) {
    return null;
  }
  if (criteria.text !== undefined && !normalizeWhitespace(context).includes(criteria.text)) {
    return null;
  }
  if (
    criteria.tag === undefined &&
    criteria.classTokens.length === 0 &&
    criteria.text === undefined
  ) {
    return null;
  }
  return { line: lineNo, column };
};

const scanFile = (
  fs: AnchorFs,
  file: string,
  targetLine: number,
  criteria: Criteria,
  maxFileBytes: number,
): FileOutcome => {
  let content: string;
  try {
    if (fs.statSync(file).size > maxFileBytes) {
      return { kind: 'error', reason: 'file-too-large' };
    }
    content = fs.readFileSync(file, 'utf8');
  } catch {
    return { kind: 'error', reason: 'file-not-found' };
  }
  const lines = splitLines(content);
  if (targetLine > lines.length) {
    return { kind: 'error', reason: 'line-out-of-range' };
  }
  if (criteria.owner !== undefined && !declaresOwner(content, criteria.owner)) {
    return { kind: 'scanned', file, matches: [] };
  }
  const from = Math.max(1, targetLine - ANCHOR_WINDOW);
  const to = Math.min(lines.length, targetLine + ANCHOR_WINDOW);
  const matches: Match[] = [];
  for (let lineNo = from; lineNo <= to; lineNo += 1) {
    const match = lineMatches(lines, lineNo, criteria);
    if (match !== null) {
      matches.push(match);
    }
  }
  return { kind: 'scanned', file, matches };
};

const toRelativeFile = (projectRoot: string, absolute: string): string =>
  relative(canonicalizeWslUnc(projectRoot), canonicalizeWslUnc(absolute)).replace(/\\/g, '/');

/** spec §6.6.4 판정. candidates 는 realpath 검증 완료 projectRoot 내부 절대경로여야 한다. */
export const verifyAnchor = (input: VerifyAnchorInput): SourceAnchorVerification => {
  const { location, projectRoot, candidates } = input;
  const base = {
    rootResolutionSource: input.rootResolution.source,
    ...(projectRoot === undefined ? {} : { projectRoot }),
    originalLine: location.line,
    originalColumn: location.column,
  };
  const candidateFiles = candidates.length > 1 ? { candidateFiles: [...candidates] } : {};
  const ambiguous = (
    reason: VerificationReason,
    matchCount = 0,
    extra: Partial<SourceAnchorVerification> = {},
  ): SourceAnchorVerification => ({
    ...base,
    confidence: 'ambiguous',
    matchCount,
    ...candidateFiles,
    ...extra,
    reason,
  });

  if (input.reason !== undefined) {
    return ambiguous(input.reason);
  }
  if (projectRoot === undefined || candidates.length === 0) {
    return ambiguous('file-not-found');
  }

  const criteria = buildCriteria(input.fingerprint);
  if (criteria.tag === undefined && isWeakFingerprint(criteria)) {
    return ambiguous('insufficient-fingerprint');
  }

  const maxFileBytes = input.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES;
  const outcomes = candidates.map((file) =>
    scanFile(input.fs, file, location.line, criteria, maxFileBytes),
  );

  // 단일 후보의 파일 수준 오류(5MB 초과·범위 초과·읽기 실패)는 그 사유로 보고한다.
  const single = outcomes.length === 1 ? outcomes[0] : undefined;
  if (single?.kind === 'error') {
    return ambiguous(single.reason);
  }

  const scanned = outcomes.filter(
    (outcome): outcome is Extract<FileOutcome, { kind: 'scanned' }> => outcome.kind === 'scanned',
  );
  const matchCount = scanned.reduce((sum, outcome) => sum + outcome.matches.length, 0);
  const matchedFiles = scanned.filter((outcome) => outcome.matches.length > 0);

  // E-12: 태그 단독 지문(jsxTagHint 만 존재)은 owner 등장·matchCount 와 무관하게 유일 식별 불가.
  if (isWeakFingerprint(criteria)) {
    return ambiguous('insufficient-fingerprint', matchCount);
  }
  if (matchedFiles.length === 0) {
    return ambiguous(candidates.length > 1 ? 'duplicate-file-candidates' : 'no-fingerprint-match');
  }
  if (matchedFiles.length > 1) {
    // E-10: 동명 파일 2개 이상 일치
    return ambiguous('duplicate-file-candidates', matchCount);
  }

  const winner = matchedFiles[0];
  if (winner === undefined) {
    return ambiguous('no-fingerprint-match');
  }
  const exactMatch = winner.matches.find((match) => match.line === location.line);
  const resolved = (match: Match, confidence: 'exact' | 'anchored'): SourceAnchorVerification => ({
    ...base,
    confidence,
    resolvedFile: winner.file,
    resolvedRelativeFile: toRelativeFile(projectRoot, winner.file),
    resolvedLine: match.line,
    resolvedColumn: confidence === 'exact' ? location.column : match.column,
    lineDelta: match.line - location.line,
    matchCount: winner.matches.length,
  });

  // E-11: line ± 5 내 복수 일치면 목표 줄 일치여도 확정 금지
  if (winner.matches.length !== 1) {
    return ambiguous('multiple-matches', winner.matches.length);
  }
  // exact: 드리프트 0 위치에서 일치 + 파일 후보 단일
  if (exactMatch !== undefined && candidates.length === 1) {
    return resolved(exactMatch, 'exact');
  }
  const only = winner.matches[0];
  return only === undefined ? ambiguous('no-fingerprint-match') : resolved(only, 'anchored');
};

/** pipeline 주입용 AnchorVerifier. */
export const createCodeAnchorVerifier =
  (fs: AnchorFs, options: { readonly maxFileBytes?: number } = {}): AnchorVerifier =>
  (input) =>
    verifyAnchor({ ...input, fs, ...options });

/**
 * spec §6.6.4 — 확정(exact/anchored) 시 location.file·line·column 을 resolved* 와 동기화하고
 * 원시 경로는 rawFile 에 보존한다(기존 rawFile 이 있으면 그대로 유지). ambiguous 면 입력 그대로.
 */
export const syncLocationWithVerification = (
  location: SourceLocation,
  verification: SourceAnchorVerification | undefined,
): SourceLocation => {
  if (
    verification === undefined ||
    verification.confidence === 'ambiguous' ||
    verification.resolvedRelativeFile === undefined ||
    verification.resolvedLine === undefined
  ) {
    return location;
  }
  const file = verification.resolvedRelativeFile;
  const rawFile = location.rawFile ?? (file === location.file ? undefined : location.file);
  return {
    ...location,
    file,
    line: verification.resolvedLine,
    column: verification.resolvedColumn ?? location.column,
    ...(rawFile === undefined ? {} : { rawFile }),
  };
};
