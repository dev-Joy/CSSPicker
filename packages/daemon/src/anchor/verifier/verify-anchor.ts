import { relative } from 'node:path';
import {
  ANCHOR_MAX_FILE_BYTES,
  ANCHOR_WINDOW,
  type SourceAnchorVerification,
  type SourceLocation,
  type VerificationReason,
} from '@csspicker/shared';
import {
  createAnchorResultCache,
  buildAnchorCacheKey,
  buildAnchorLocationKey,
  type AnchorResultCache,
} from '../../cache/anchor-result-cache.js';
import {
  createFileContentCache,
  type FileContentCache,
  type FileKeyInfo,
} from '../../cache/file-content-cache.js';
import type { FsDeps } from '../../fs-deps.js';
import { canonicalizeWslUnc } from '../../path/path-candidates.js';
import type { AnchorVerifier, AnchorVerifierInput } from '../../pipeline/change-pipeline.js';
import { maskCode, maskRegexLiterals } from './code-mask.js';
import { maskJsxText } from './jsx-tags.js';
import {
  type Criteria,
  type Match,
  declaresOwner,
  buildCriteria,
  isWeakFingerprint,
  findMatches,
} from './fingerprint-match.js';

// spec §6.6.4 · FR-12 · E-10~E-14 — 코드 앵커 confidence 판정.
// 슬라이스 [max(1, line-5), min(totalLines, line+5)] 에서 지문(jsxTagHint·staticClassTokens·textSnippet,
// ownerComponentName 선언 컨텍스트)을 대조한다. 추측 금지: 유일하지 않으면 ambiguous.
// 일치 단위: jsxTagHint 가 있으면 여는 태그 출현(`<Tag`)마다 하나의 후보로 세고, 동일 태그 깊이가 0 이 되는
// 지점까지를 문맥으로 staticClassTokens(1개 이상)·textSnippet(공백 정규화 부분 문자열)을 대조한다.
// 같은 줄에 동일 요소가 2개 있으면 2건으로 계수한다(E-11). 없으면 줄 단위로 대조한다.
// 대조 위치는 여는 태그의 `className`/`class` 속성 값과 JSX 텍스트 노드(원문 raw)로 한정한다.
// textSnippet 은 요소 문맥에서는 raw JSX 텍스트 노드로(텍스트 내 `'`·`"`·`//`·`<` 보존), 줄 단위 경로에서는
// 문자열·주석을 마스킹한 줄의 JSX 텍스트 노드로 비교한다(코드·주석 라인 오인 방지).

export type AnchorFs = Pick<FsDeps, 'stat' | 'realpath' | 'readFile'>;

export type VerifyAnchorInput = AnchorVerifierInput & {
  readonly fs: AnchorFs;
  /** 공유 파일 내용·maskCode 캐시. 생략 시 1회용 캐시를 만들어 캐시 간 공유 없이 동작한다. */
  readonly files?: FileContentCache;
  /** 앵커 검증 결과 캐시. 주입 시 hit 이면 재검증을 생략한다. */
  readonly anchors?: AnchorResultCache;
  /** 테스트용 상한 재정의(기본 ANCHOR_MAX_FILE_BYTES = 5MB). */
  readonly maxFileBytes?: number;
};

/** 여러 줄 JSX 의 여는 태그~닫는 지점까지 대조 문맥으로 보는 최대 줄 수(앵커 줄 포함 이후). */
const ELEMENT_CONTEXT_LINES = 10;

type FileOutcome =
  | { readonly kind: 'scanned'; readonly file: string; readonly matches: readonly Match[] }
  | {
      readonly kind: 'disqualified';
      readonly reason: 'line-out-of-range' | 'file-not-found';
    }
  | { readonly kind: 'unreadable'; readonly reason: 'file-too-large' };

const splitLines = (content: string): string[] => {
  const lines = content.split(/\r?\n/);
  if (lines.length > 1 && lines[lines.length - 1] === '') {
    lines.pop();
  }
  return lines;
};

const scanFile = async (
  files: FileContentCache,
  file: string,
  targetLine: number,
  criteria: Criteria,
  keyInfo?: FileKeyInfo | null,
): Promise<FileOutcome> => {
  const scanned = await files.get(file, keyInfo);
  if (scanned.kind === 'unreadable') {
    return { kind: 'unreadable', reason: 'file-too-large' };
  }
  if (scanned.kind === 'disqualified') {
    return { kind: 'disqualified', reason: 'file-not-found' };
  }
  const content = scanned.raw;
  const lines = splitLines(content);
  if (targetLine > lines.length) {
    return { kind: 'disqualified', reason: 'line-out-of-range' };
  }
  const masked = scanned.masked;
  if (criteria.owner !== undefined && !declaresOwner(masked, criteria.owner)) {
    return { kind: 'scanned', file, matches: [] };
  }
  const maskedLines = splitLines(masked);
  const from = Math.max(1, targetLine - ANCHOR_WINDOW);
  const to = Math.min(lines.length, targetLine + ANCHOR_WINDOW);
  // 요소 문맥은 앵커 줄 + ELEMENT_CONTEXT_LINES 줄까지만 확장한다(그 이후 텍스트는 대조에서 제외).
  const contextEnd = Math.min(lines.length, targetLine + ELEMENT_CONTEXT_LINES);
  const windowRaw = lines.slice(from - 1, contextEnd).join('\n');
  const windowMasked = maskRegexLiterals(maskedLines.slice(from - 1, contextEnd).join('\n'));
  // 텍스트 마스킹은 다음 `<` 직전에서 끝나므로 텍스트 직후 여는 태그도 후보 위치로 인식된다.
  const windowPositions = maskJsxText(windowMasked);
  const matches = findMatches(
    windowRaw,
    windowMasked,
    from,
    to,
    targetLine,
    criteria,
    windowPositions,
  );
  return { kind: 'scanned', file, matches };
};

const toRelativeFile = (projectRoot: string, absolute: string): string =>
  relative(canonicalizeWslUnc(projectRoot), canonicalizeWslUnc(absolute)).replace(/\\/g, '/');

/** spec §6.6.4 판정. candidates 는 realpath 검증 완료 projectRoot 내부 절대경로여야 한다. */
export const verifyAnchor = async (input: VerifyAnchorInput): Promise<SourceAnchorVerification> => {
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
  const files =
    input.files ?? createFileContentCache({ fs: input.fs, mask: maskCode, maxFileBytes });

  // 앵커 결과 캐시 — 파일 메타(realpath/mtimeMs/size/ino) + 검증 입력(location·지문·루트·사유) 키.
  let cacheKey: string | null = null;
  let keyInfos: readonly (FileKeyInfo | null)[] | undefined;
  if (input.anchors !== undefined) {
    keyInfos = await Promise.all(candidates.map((file) => files.keyInfoOf(file)));
    const candidateKeys = keyInfos.map((info) => info?.key ?? null);
    if (candidateKeys.every((key): key is string => key !== null)) {
      cacheKey = buildAnchorCacheKey({
        candidateKeys,
        locationKey: buildAnchorLocationKey({
          line: location.line,
          column: location.column,
          ...(input.fingerprint?.ownerComponentName === undefined
            ? {}
            : { componentName: input.fingerprint.ownerComponentName }),
          sourceTag: location.source,
          ...(input.fingerprint === undefined ? {} : { fingerprint: input.fingerprint }),
        }),
        ...(projectRoot === undefined ? {} : { projectRoot }),
        rootSource: input.rootResolution.source,
        ...(input.reason === undefined ? {} : { reason: input.reason }),
      });
      const hit = input.anchors.get(cacheKey);
      if (hit !== undefined) {
        return hit;
      }
    }
  }
  const remember = (value: SourceAnchorVerification): SourceAnchorVerification => {
    if (cacheKey !== null) {
      input.anchors?.set(cacheKey, value);
    }
    return value;
  };

  const outcomes: FileOutcome[] = await Promise.all(
    candidates.map((file, index) =>
      scanFile(files, file, location.line, criteria, keyInfos?.[index]),
    ),
  );

  // 후보 파일 오류는 후보 수와 무관하게 적용한다(§6.6.4·E-10·E-13). disqualified(범위 초과·미존재)
  // 후보는 확정 대상에서 제외하고, 5MB 초과(unreadable) 후보가 하나라도 있으면 검증 불가로 확정하지 않는다.
  const scanned = outcomes.filter(
    (outcome): outcome is Extract<FileOutcome, { kind: 'scanned' }> => outcome.kind === 'scanned',
  );
  const disqualified = outcomes.filter(
    (outcome): outcome is Extract<FileOutcome, { kind: 'disqualified' }> =>
      outcome.kind === 'disqualified',
  );
  const unreadable = outcomes.some((outcome) => outcome.kind === 'unreadable');

  // (a) 검증 가능 후보 0개 — 후보 수와 무관하게 file-too-large > line-out-of-range > file-not-found.
  if (scanned.length === 0) {
    if (unreadable) {
      return remember(ambiguous('file-too-large'));
    }
    if (disqualified.some((outcome) => outcome.reason === 'line-out-of-range')) {
      return remember(ambiguous('line-out-of-range'));
    }
    return remember(ambiguous('file-not-found'));
  }

  const matchCount = scanned.reduce((sum, outcome) => sum + outcome.matches.length, 0);
  const matchedFiles = scanned.filter((outcome) => outcome.matches.length > 0);

  // (b) 5MB 초과 후보가 1개라도 있으면 일치 수·중복 판정과 무관하게 확정하지 않는다(§6.6.4 우선순위).
  if (unreadable) {
    return remember(ambiguous('file-too-large', matchCount));
  }
  // (c) E-12: 태그 단독 지문(jsxTagHint 만 존재)은 owner 등장·matchCount 와 무관하게 유일 식별 불가.
  if (isWeakFingerprint(criteria)) {
    return remember(ambiguous('insufficient-fingerprint', matchCount));
  }
  // (d) E-10: 동명 파일 2개 이상 일치
  if (matchedFiles.length > 1) {
    return remember(ambiguous('duplicate-file-candidates', matchCount));
  }
  // (e) 일치 0건 — 후보가 여럿일 때 동명 충돌로 본다.
  // 부적격 후보(line-out-of-range)도 후보 수에 포함해 기존 E-10 판정(0개 일치 + 후보 2개 → duplicate)을 유지한다.
  if (matchedFiles.length === 0) {
    return remember(
      ambiguous(
        candidates.length > 1 ? 'duplicate-file-candidates' : 'no-fingerprint-match',
        matchCount,
      ),
    );
  }

  const winner = matchedFiles[0];
  if (winner === undefined) {
    return remember(ambiguous('no-fingerprint-match'));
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
    return remember(ambiguous('multiple-matches', winner.matches.length));
  }
  // exact: 드리프트 0 위치에서 일치 + 파일 후보 단일(부적격 후보가 섞이면 anchored + lineDelta 0 유지)
  if (exactMatch !== undefined && candidates.length === 1) {
    return remember(resolved(exactMatch, 'exact'));
  }
  const only = winner.matches[0];
  return remember(
    only === undefined ? ambiguous('no-fingerprint-match') : resolved(only, 'anchored'),
  );
};

/** pipeline 주입용 AnchorVerifier — 캐시 인스턴스를 1회만 만들어 재사용한다. */
export const createCodeAnchorVerifier = (
  fs: AnchorFs,
  options: {
    readonly maxFileBytes?: number;
    readonly files?: FileContentCache;
    readonly anchors?: AnchorResultCache;
  } = {},
): AnchorVerifier => {
  const maxFileBytes = options.maxFileBytes ?? ANCHOR_MAX_FILE_BYTES;
  const files = options.files ?? createFileContentCache({ fs, mask: maskCode, maxFileBytes });
  const anchors = options.anchors ?? createAnchorResultCache();
  return (input) =>
    verifyAnchor({
      ...input,
      fs,
      files,
      anchors,
      ...(options.maxFileBytes === undefined ? {} : { maxFileBytes }),
    });
};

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
