import { randomUUID } from 'node:crypto';
import { isAbsolute, join } from 'node:path';
import {
  isDomMovePendingChange,
  isDomMovePendingChangeDraftInput,
  isProtectedArea,
  isTextChangePendingChange,
  isTextChangePendingChangeDraftInput,
  normalizeOriginKey,
  normalizeStyleRequest,
  type ChangeWarning,
  type ComponentNode,
  type DomMoveMutation,
  type ParentChange,
  type ParentResolution,
  type PendingChange,
  type PendingChangeDraftInput,
  type ReactTarget,
  type SourceAnchorVerification,
  type SourceLocation,
  type StructuredParent,
  type StyleReference,
  type VerificationReason,
} from '@csspicker/shared';
import {
  createCodeAnchorVerifier,
  syncLocationWithVerification,
} from '../anchor/code-anchor-verifier.js';
import {
  DEFINITION_LOCATION_UNRESOLVED_WARNING,
  resolveDefinitionLocation,
} from '../anchor/definition-location-resolver.js';
import type { AnchorResultCache } from '../cache/anchor-result-cache.js';
import type { FileContentCache } from '../cache/file-content-cache.js';
import type { FsDeps } from '../fs-deps.js';
import {
  normalizeBundlerPath,
  type NormalizedBundlerPath,
} from '../path/bundler-path-normalizer.js';
import {
  asRealPath,
  canonicalizeWslUnc,
  isWithinRoot,
  resolveCandidates,
} from '../path/path-candidates.js';
import { hasParentSegment, toPosixRelative } from '../path/path-relative.js';
import { distroFromUncPath, toRuntimePath, type RuntimeEnv } from '../path/wsl-path-bridge.js';
import type { ProjectRootResolution, ProjectRootResolver } from '../root/project-root-resolver.js';
import {
  createNextScanBudget,
  type NextLocalSourceMapResolver,
  type NextScanBudget,
} from '../sourcemap/next-eval-sourcemap-resolver.js';
import type { SourceMapResolver } from '../sourcemap/sourcemap-resolver.js';

// spec §6.4.4 POST /changes 파이프라인 · FR-10 · FR-11 (Step 4)
// location 별: 1) 역매핑 → 2) 번들러 경로 정규화(+WSL 변환) → 3) projectRoot 확정 → 4) 후보 수집
// → 5) realpath 기준 protected-area·isUserCode 보정(자동 skip 금지, A-03) → 6) 앵커 검증(§6.6.4, Step 5)
// → 확정(exact/anchored) 시 location 을 resolved* 와 동기화 → 7) 사용자 컴포넌트 노드 definitionLocation(§6.6.6).
// §6.8: before 는 생성·보정하지 않고 입력 그대로 저장·전달한다.

export type PipelineFs = Pick<FsDeps, 'exists' | 'realpath' | 'readFile' | 'readdir' | 'stat'>;

/** 앵커 검증 입력 — C2 `verifyAnchor` 가 이 계약을 구현해 `anchor` 로 주입한다. */
export type AnchorVerifierInput = {
  /** realpath 검증 완료 projectRoot 내부 절대경로 후보(복수 가능). */
  readonly candidates: readonly string[];
  readonly projectRoot?: string;
  readonly rootResolution: ProjectRootResolution;
  /** 역매핑·정규화 후 location(file 은 정규화 경로, rawFile 보존). */
  readonly location: SourceLocation;
  readonly fingerprint?: PendingChangeDraftInput['reactTarget']['fingerprint'];
  /** 후보 수집 전 단계에서 판정된 사유(경로 탈출·파일 미존재 등). */
  readonly reason?: VerificationReason;
};

export type AnchorVerifier = (input: AnchorVerifierInput) => Promise<SourceAnchorVerification>;

/** 앵커 스텁 — 항상 ambiguous(롤백·테스트용. 기본 앵커는 code-anchor-verifier). */
export const stubAnchorVerifier: AnchorVerifier = async (input) => ({
  confidence: 'ambiguous',
  rootResolutionSource: input.rootResolution.source,
  ...(input.projectRoot === undefined ? {} : { projectRoot: input.projectRoot }),
  originalLine: input.location.line,
  originalColumn: input.location.column,
  matchCount: 0,
  ...(input.candidates.length > 1 ? { candidateFiles: [...input.candidates] } : {}),
  reason: input.reason ?? 'no-fingerprint-match',
});

export type ChangePipelineDeps = {
  readonly now?: () => number;
  readonly randomUUID?: () => string;
  /** 경로 해석 의존성. 생략 시 Step 3 동작(식별자·origin 정규화만). */
  readonly resolution?: {
    readonly sourceMap: SourceMapResolver;
    readonly rootResolver: ProjectRootResolver;
    readonly fs: PipelineFs;
    readonly runtime: RuntimeEnv;
    readonly wslDistro?: string;
    /** 생략 시 resolution.fs 기반 code-anchor-verifier. */
    readonly anchor?: AnchorVerifier;
    /** 요청 경로 공유 파일 내용·maskCode 캐시(definitionLocation·폴백 앵커 재사용). */
    readonly files?: FileContentCache;
    /** 요청 경로 공유 앵커 결과 캐시(폴백 앵커 재사용). */
    readonly anchors?: AnchorResultCache;
    /** projectRoot `.next` 로컬 소스맵 2차 역매핑(Next Webpack eval·RSC). 생략 시 2차 역매핑 생략. */
    readonly nextLocalSourceMap?: NextLocalSourceMapResolver;
  };
};

export type ChangePipelineContext = {
  readonly signal?: AbortSignal;
};

export type ResolvableChange = {
  readonly origin: string;
  readonly reactTarget: ReactTarget;
  readonly warnings?: readonly ChangeWarning[];
  readonly kind?: 'style' | 'dom_move' | 'text_change';
  readonly mutation?: DomMoveMutation;
  readonly sourcePathHints?: readonly string[];
  readonly styleReference?: StyleReference;
  readonly parentChange?: ParentChange;
  readonly structuredParent?: StructuredParent;
};

export type RevalidationResult = Pick<
  PendingChange,
  'reactTarget' | 'verification' | 'warnings'
> & {
  readonly mutation?: DomMoveMutation;
  readonly styleReference?: StyleReference;
  readonly parentChange?: ParentChange;
  readonly structuredParent?: StructuredParent;
};

export type ChangePipeline = {
  process(input: PendingChangeDraftInput, context?: ChangePipelineContext): Promise<PendingChange>;
  /** 기존 pending/claimed 항목을 재등록 없이 재검증한다(resolution 미주입·실패 시 null). */
  revalidate(change: PendingChange): Promise<RevalidationResult | null>;
};

export const SOURCEMAP_UNRESOLVED_WARNING: ChangeWarning = Object.freeze({
  code: 'sourcemap-unresolved',
  message: 'source map reverse mapping failed; bundle coordinates are kept in rawFile',
});

export const PROTECTED_AREA_WARNING: ChangeWarning = Object.freeze({
  code: 'protected-area',
  message: 'resolved source is inside node_modules or outside the project root; do not edit it',
});

type Resolution = NonNullable<ChangePipelineDeps['resolution']>;

const HTTP_URL = /^https?:\/\//i;
/** webpack·Turbopack·RSC 서버 프레임 — http(s) 번들이 아니므로 역매핑 대상이 아니다. */
const SCHEME_FRAME = /^(?:webpack-internal|webpack|about|rsc|turbopack):\/\//i;
/** 로컬 `.next` 2차 역매핑 대상 — webpack-internal·RSC 서버 래퍼·`.next` 내부 file URL. */
const LOCAL_REMAP_FRAME =
  /^(?:webpack-internal:\/\/|(?:about|rsc):\/\/React\/Server\/|file:\/\/[^?#]*\/\.next\/)/i;

const bundleUrlOf = (location: SourceLocation): string | null => {
  const candidate = location.rawFile ?? location.file;
  return HTTP_URL.test(candidate) ? candidate : null;
};

/** 1) 역매핑: source==='unresolved' 이고 번들 URL 이 있으면 원본 좌표로 교체. 실패 시 null. */
const reverseMap = async (
  deps: Resolution,
  location: SourceLocation,
  allowFetch: boolean,
): Promise<ReverseMapResult> => {
  if (location.source !== 'unresolved') {
    return { location, failed: false };
  }
  const bundleUrl = bundleUrlOf(location);
  if (bundleUrl === null) {
    const raw = location.rawFile ?? location.file;
    // 스킴 프레임(`webpack-internal://`·`about://React/Server/` 등)은 http(s) 번들이 아니라 역매핑할 수 없다.
    // 실패로 기록해 원문을 rawFile 에 남긴다(E-02, 크래시 금지).
    return SCHEME_FRAME.test(raw)
      ? { location: { ...location, rawFile: raw }, failed: true }
      : { location, failed: false };
  }
  const mapped = allowFetch
    ? await deps.sourceMap.resolve(bundleUrl, location.line, location.column)
    : null;
  if (mapped === null) {
    return { location: { ...location, rawFile: bundleUrl }, failed: true };
  }
  return {
    location: {
      file: mapped.source,
      line: mapped.line,
      column: mapped.column,
      source: 'debugStack+sourcemap',
      rawFile: bundleUrl,
    },
    failed: false,
  };
};

type ReverseMapResult = { location: SourceLocation; failed: boolean };

/**
 * 1-2) projectRoot 확정 후 로컬 `.next` 소스맵 2차 역매핑(INT-20261206-190005 FR-02·FR-04·FR-05).
 * 루프백 요청·projectRoot 확정·리졸버 주입 시, 1차가 해석하지 못한 스킴 프레임(debugInfo 포함)만 대상.
 * 실패 시 `debugStack+sourcemap` 표기 없이 원 좌표 유지. debugInfo 프레임은 역매핑 성공 외 모든 경로
 * (리졸버 실패·진입 조건 미충족 포함)에서 failed=true(rawFile 보존)로 `sourcemap-unresolved` 경고 대상
 * (AC-06·E-06), unresolved 는 입력 result 그대로.
 * `budget` 은 요청 1건 내 모든 호출이 공유하는 스캔 예산(NFR-02).
 */
const remapLocal = async (
  deps: Resolution,
  result: ReverseMapResult,
  projectRoot: string | undefined,
  local: boolean,
  budget: NextScanBudget,
): Promise<ReverseMapResult> => {
  const { location } = result;
  const resolver = deps.nextLocalSourceMap;
  const raw = location.rawFile ?? location.file;
  if (
    (location.source !== 'unresolved' && location.source !== 'debugInfo') ||
    !LOCAL_REMAP_FRAME.test(raw)
  ) {
    return result;
  }
  const unresolved = (): ReverseMapResult =>
    location.source === 'debugInfo'
      ? { location: { ...location, rawFile: raw }, failed: true }
      : result;
  // 진입 조건 미충족(비루프백·projectRoot 미확정·리졸버 미주입)도 역매핑 실패와 동일 취급(E-06·FR-06). 스캔은 0회.
  if (!local || projectRoot === undefined || resolver === undefined) {
    return unresolved();
  }
  try {
    const mapped = await resolver.resolve(raw, location.line, location.column, projectRoot, budget);
    if (mapped === null) {
      return unresolved();
    }
    return {
      location: {
        file: mapped.source,
        line: mapped.line,
        column: mapped.column,
        source: 'debugStack+sourcemap',
        rawFile: raw,
      },
      failed: false,
    };
  } catch {
    return unresolved();
  }
};

/**
 * distro 는 설정값 우선, 없으면 확정된 projectRoot 의 WSL UNC 접두(`\\wsl$\<distro>\`)에서 얻는다
 * (Windows 데몬 + WSL dev 서버의 Linux 루트 경로, §6.6.3 2행). 둘 다 없으면 변환 null(E-15).
 */
const normalizeLocationPath = (
  deps: Resolution,
  location: SourceLocation,
  projectRoot?: string,
): NormalizedBundlerPath | null => {
  if (location.source === 'unresolved' && !SCHEME_FRAME.test(location.file)) {
    return null;
  }
  const normalized = normalizeBundlerPath(location.file);
  const distro =
    deps.wslDistro ?? (projectRoot === undefined ? undefined : distroFromUncPath(projectRoot));
  return normalized === null ? null : toRuntimePath(normalized, deps.runtime, distro);
};

/** §6.2-3 판정 — `\\wsl.localhost\`·`\\wsl$\` 접두 차이는 동일 공유로 보고 비교한다. */
const isProtected = (realPath: string, projectRoot: string): boolean =>
  isProtectedArea(canonicalizeWslUnc(realPath), canonicalizeWslUnc(projectRoot));

type ProtectionVerdict = 'user' | 'protected' | 'unknown';

/** realpath 기준 E-10 판정(§6.2-3). 결정 불가면 unknown(Extension 값 유지). */
const judgeProtection = async (
  deps: Resolution,
  normalized: NormalizedBundlerPath | null,
  candidates: readonly string[],
  projectRoot: string | undefined,
): Promise<ProtectionVerdict> => {
  if (normalized === null || projectRoot === undefined) {
    return 'unknown';
  }
  if (candidates.length > 0) {
    return candidates.every((candidate) => isProtected(candidate, projectRoot))
      ? 'protected'
      : 'user';
  }
  // 실존하지만 projectRoot 밖(외부 symlink 포함)이면 보호 영역
  const path =
    normalized.kind === 'project-relative' ? join(projectRoot, normalized.path) : normalized.path;
  try {
    if (await deps.fs.exists(path)) {
      return isProtected(await deps.fs.realpath(path), projectRoot) ? 'protected' : 'user';
    }
  } catch {
    return 'unknown';
  }
  return 'unknown';
};

/** 정규화 결과를 location.file 에 반영(원시 경로는 rawFile 에 보존). */
const withNormalizedFile = (
  location: SourceLocation,
  normalized: NormalizedBundlerPath | null,
  candidates: readonly string[],
  projectRoot: string | undefined,
): SourceLocation => {
  if (normalized === null) {
    return location;
  }
  const only = candidates.length === 1 ? candidates[0] : undefined;
  const file =
    only !== undefined && projectRoot !== undefined && !isProtected(only, projectRoot)
      ? toPosixRelative(projectRoot, only)
      : normalized.path;
  if (file === location.file) {
    return location;
  }
  return { ...location, file, rawFile: location.rawFile ?? location.file };
};

const appendWarning = (warnings: ChangeWarning[], warning: ChangeWarning): void => {
  if (!warnings.some((existing) => existing.code === warning.code)) {
    warnings.push({ ...warning });
  }
};

const isLoopbackOriginKey = (originKey: string | null): boolean =>
  originKey !== null && originKey.startsWith('http://127.0.0.1:');

/** 재검증 시 재계산으로 대체·제거해야 하는 데몬 계산 경고 코드(기저 입력 경고는 보존). */
const DAEMON_COMPUTED_WARNING_CODES: ReadonlySet<string> = new Set([
  'sourcemap-unresolved',
  'protected-area',
  'definition-location-unresolved',
]);

const domMoveMutationOf = (input: ResolvableChange): DomMoveMutation | undefined =>
  input.kind === 'dom_move' && input.mutation !== undefined ? input.mutation : undefined;

/** 정규화 경로 → realpath 검증 완료 projectRoot 내부 절대경로 후보(§6.6.2-4·5). */
const toCandidateFiles = async (
  resolution: Resolution,
  file: string,
  projectRoot: string,
): Promise<string[]> => {
  const normalized = normalizeBundlerPath(file);
  if (normalized === null) {
    return [];
  }
  const distro = resolution.wslDistro ?? distroFromUncPath(projectRoot);
  const runtimePath = toRuntimePath(normalized, resolution.runtime, distro);
  return runtimePath === null ? [] : resolveCandidates(runtimePath, projectRoot, resolution.fs);
};

/**
 * §6.6.6-2 후보 보강: Source Map `sources` 중 노드 이름을 포함하는 원본 파일.
 * `listSources` 미지원 의존성(테스트 스텁 포함)이면 빈 배열(추측 금지).
 */
const sourceMapCandidates = async (
  resolution: Resolution,
  name: string,
  projectRoot: string,
  bundles: readonly string[],
): Promise<string[]> => {
  const listSources = resolution.sourceMap.listSources;
  if (listSources === undefined) {
    return [];
  }
  const files = new Set<string>();
  for (const bundle of bundles) {
    let sources: readonly string[] | null;
    try {
      sources = await listSources.call(resolution.sourceMap, bundle);
    } catch {
      sources = null;
    }
    if (sources === null) {
      continue;
    }
    for (const source of sources) {
      if (!source.includes(name)) {
        continue;
      }
      for (const file of await toCandidateFiles(resolution, source, projectRoot)) {
        files.add(file);
      }
    }
  }
  return [...files];
};

/** 데몬만 definitionLocation 을 산출한다 — Extension 이 보낸 값은 폐기한다(§6.1.2). */
const stripDefinitionLocation = ({
  definitionLocation: _existing,
  ...rest
}: ComponentNode): ComponentNode => rest;

/**
 * §6.6.6 · FR-15 — componentChain(leaf→ancestor)의 첫 `isUserCode` 노드에 선언 위치를 부착한다.
 * 후보: ① reactTarget.location 원본 파일 → ② 노드 location 파일 → ③ Source Map sources 중 이름 포함 파일.
 * 산출 실패는 필드를 비우고 `definition-location-unresolved` 경고 1회(크래시 금지, NFR-04).
 */
const attachDefinitionLocation = async (
  resolution: Resolution,
  target: PendingChangeDraftInput['reactTarget'],
  componentChain: ComponentNode[],
  projectRoot: string | undefined,
  warnings: ChangeWarning[],
): Promise<void> => {
  const index = componentChain.findIndex((node) => node.isUserCode);
  const node = index < 0 ? undefined : componentChain[index];
  if (node === undefined) {
    return;
  }
  // projectRoot 미확정·원 좌표 unresolved 는 후보 검증 자체가 불가능하다 — 산출 생략(E-30 목록 외).
  if (projectRoot === undefined || target.location.source === 'unresolved') {
    return;
  }
  let resolved: SourceLocation | null = null;
  try {
    let candidates = await toCandidateFiles(resolution, target.location.file, projectRoot);
    if (candidates.length === 0 && node.location !== undefined) {
      candidates = await toCandidateFiles(resolution, node.location.file, projectRoot);
    }
    if (candidates.length === 0) {
      const bundles = [
        target.location.rawFile,
        target.location.file,
        node.location?.rawFile,
        node.location?.file,
      ].filter((value): value is string => value !== undefined && HTTP_URL.test(value));
      candidates = await sourceMapCandidates(resolution, node.name, projectRoot, [
        ...new Set(bundles),
      ]);
    }
    resolved = await resolveDefinitionLocation(
      {
        name: node.name,
        candidateFiles: candidates,
        ownerLine: target.location.line,
        source: node.location?.source ?? target.location.source,
      },
      resolution.fs,
      resolution.files === undefined ? {} : { files: resolution.files },
    );
  } catch {
    resolved = null;
  }
  if (resolved === null) {
    appendWarning(warnings, DEFINITION_LOCATION_UNRESOLVED_WARNING);
    return;
  }
  // E-01 · NFR-05 2차 방어: 후보 수집 단계에서 차단되었어야 할 projectRoot 밖 경로를 재확인한다.
  if (!isWithinRoot(asRealPath(resolved.file), asRealPath(projectRoot))) {
    appendWarning(warnings, DEFINITION_LOCATION_UNRESOLVED_WARNING);
    return;
  }
  componentChain[index] = {
    ...node,
    definitionLocation: { ...resolved, file: toPosixRelative(projectRoot, resolved.file) },
  };
};

export const createChangePipeline = (deps: ChangePipelineDeps = {}): ChangePipeline => {
  const now = deps.now ?? Date.now;
  const uuid = deps.randomUUID ?? randomUUID;
  // 캐시 인스턴스를 1회만 만들어 요청 간 재사용한다(앵커 미주입 시 폴백).
  const fallbackAnchor =
    deps.resolution === undefined
      ? undefined
      : (deps.resolution.anchor ??
        createCodeAnchorVerifier(deps.resolution.fs, {
          ...(deps.resolution.files === undefined ? {} : { files: deps.resolution.files }),
          ...(deps.resolution.anchors === undefined ? {} : { anchors: deps.resolution.anchors }),
        }));

  const resolveSingleLocation = async (
    resolution: Resolution,
    location: SourceLocation | null,
    projectRoot: string | undefined,
    local: boolean,
    scanBudget: NextScanBudget,
    warnings: ChangeWarning[],
    prefetched?: ReverseMapResult,
  ): Promise<SourceLocation | null> => {
    if (location === null) {
      return null;
    }
    const first = prefetched ?? (await reverseMap(resolution, location, local));
    const mapped = await remapLocal(resolution, first, projectRoot, local, scanBudget);
    if (mapped.failed) {
      appendWarning(warnings, SOURCEMAP_UNRESOLVED_WARNING);
    }
    const normalized = normalizeLocationPath(resolution, mapped.location, projectRoot);
    const candidates =
      normalized !== null && projectRoot !== undefined
        ? await resolveCandidates(normalized, projectRoot, resolution.fs)
        : [];
    const verdict = await judgeProtection(resolution, normalized, candidates, projectRoot);
    if (verdict === 'protected') {
      appendWarning(warnings, PROTECTED_AREA_WARNING);
    }
    return withNormalizedFile(mapped.location, normalized, candidates, projectRoot);
  };

  /**
   * spec §6.1.17 — 기준 요소 위치 해석. 경고를 항목에 붙이지 않고, 보호 영역·프로젝트 밖이면 null 로 지운다.
   * projectRoot 미확정이면 재검증 때 복구할 수 있게 원본을 남긴다.
   */
  const resolveStyleReference = async (
    resolution: Resolution,
    reference: StyleReference,
    projectRoot: string | undefined,
    local: boolean,
    scanBudget: NextScanBudget,
  ): Promise<StyleReference> => {
    if (projectRoot === undefined) {
      return reference;
    }
    const warnings: ChangeWarning[] = [];
    const location = await resolveSingleLocation(
      resolution,
      reference.location,
      projectRoot,
      local,
      scanBudget,
      warnings,
    );
    const outside =
      location === null ||
      warnings.some(({ code }) => code === PROTECTED_AREA_WARNING.code) ||
      hasParentSegment(location.file) ||
      (isAbsolute(location.file) && isProtected(location.file, projectRoot));
    return { ...reference, location: outside ? null : location };
  };

  const resolveOptionalReactTarget = async (
    resolution: Resolution,
    reactTarget: ReactTarget | undefined,
    projectRoot: string | undefined,
    local: boolean,
    scanBudget: NextScanBudget,
    warnings: ChangeWarning[],
  ): Promise<ReactTarget | undefined> => {
    if (reactTarget === undefined) {
      return undefined;
    }
    const resolvedLocation = await resolveSingleLocation(
      resolution,
      reactTarget.location,
      projectRoot,
      local,
      scanBudget,
      warnings,
    );
    const chain: ComponentNode[] = [];
    for (const node of reactTarget.componentChain) {
      chain.push(await resolveChainNode(resolution, node, projectRoot, local, scanBudget));
    }
    return {
      ...reactTarget,
      location: resolvedLocation ?? reactTarget.location,
      componentChain: chain,
    };
  };

  type TargetContext = {
    readonly rootResolution: ProjectRootResolution;
    readonly local: boolean;
    readonly scanBudget: NextScanBudget;
  };

  /** 요소 1개(선택 요소·부모)의 좌표를 소스로 바꾸고 앵커를 검증한다. */
  const resolveTarget = async (
    resolution: Resolution,
    target: ReactTarget,
    { rootResolution, local, scanBudget }: TargetContext,
    warnings: ChangeWarning[],
    prefetched?: ReverseMapResult,
  ): Promise<{
    readonly location: SourceLocation;
    readonly reactTarget: ReactTarget;
    readonly verification: SourceAnchorVerification;
  }> => {
    const projectRoot = rootResolution.projectRoot;
    const first = prefetched ?? (await reverseMap(resolution, target.location, local));
    // 3-1) 로컬 `.next` 2차 역매핑(루프백 한정 — E-07·NFR-01)
    const mapped = await remapLocal(resolution, first, projectRoot, local, scanBudget);
    if (mapped.failed) {
      appendWarning(warnings, SOURCEMAP_UNRESOLVED_WARNING);
    }
    // distro 미식별로 변환되지 않은 경로는 projectRoot(WSL UNC)에서 distro 를 얻어 재시도
    const normalized =
      (mapped === first ? normalizeLocationPath(resolution, first.location) : null) ??
      normalizeLocationPath(resolution, mapped.location, projectRoot);
    // 4) 후보
    const candidates =
      normalized !== null && projectRoot !== undefined
        ? await resolveCandidates(normalized, projectRoot, resolution.fs)
        : [];
    // 5) protected-area · isUserCode 보정(자동 skip 금지)
    const verdict = await judgeProtection(resolution, normalized, candidates, projectRoot);
    if (verdict === 'protected') {
      appendWarning(warnings, PROTECTED_AREA_WARNING);
    }
    const location = withNormalizedFile(mapped.location, normalized, candidates, projectRoot);

    const componentChain: ComponentNode[] = [];
    for (const node of target.componentChain) {
      componentChain.push(await resolveChainNode(resolution, node, projectRoot, local, scanBudget));
    }
    // 6) 앵커(§6.6.4)
    let reason: VerificationReason | undefined = rootResolution.reason;
    if (reason === undefined && normalized !== null && projectRoot !== undefined) {
      if (candidates.length === 0) {
        reason =
          hasParentSegment(normalized.path) || verdict === 'protected'
            ? 'path-outside-project-root'
            : 'file-not-found';
      }
    }
    const anchor = fallbackAnchor ?? resolution.anchor ?? stubAnchorVerifier;
    const verification = await anchor({
      candidates,
      ...(projectRoot === undefined ? {} : { projectRoot }),
      rootResolution,
      location,
      ...(target.fingerprint === undefined ? {} : { fingerprint: target.fingerprint }),
      ...(reason === undefined ? {} : { reason }),
    });
    return {
      location,
      reactTarget: {
        ...target,
        location: syncLocationWithVerification(location, verification),
        componentChain,
      },
      verification,
    };
  };

  const resolveLocations = async (
    resolution: Resolution,
    input: ResolvableChange,
    originKey: string | null,
  ): Promise<RevalidationResult> => {
    const warnings: ChangeWarning[] = (input.warnings ?? []).map((warning) => ({ ...warning }));
    const local = isLoopbackOriginKey(originKey);
    const target = input.reactTarget;
    const draftMutation = domMoveMutationOf(input);
    // 로컬 `.next` 스캔 예산은 요청 1건(target + componentChain) 단위로 공유(NFR-02)
    const scanBudget = createNextScanBudget();

    // 1) 역매핑(비로컬 Origin 은 Source Map 조회 미실행 — E-07)
    const first = await reverseMap(resolution, target.location, local);
    // 2) 정규화
    const hinted = normalizeLocationPath(resolution, first.location);
    const absolutePathHints: string[] =
      hinted !== null && hinted.kind !== 'project-relative' ? [hinted.path] : [];
    let relativePath: string | undefined =
      hinted?.kind === 'project-relative' ? hinted.path : undefined;

    let movedPrefetched: ReverseMapResult | undefined;
    let refPrefetched: ReverseMapResult | undefined;
    if (draftMutation !== undefined) {
      if (draftMutation.movedElementSource !== null) {
        movedPrefetched = await reverseMap(resolution, draftMutation.movedElementSource, local);
        const extraHinted = normalizeLocationPath(resolution, movedPrefetched.location);
        if (extraHinted !== null) {
          if (extraHinted.kind !== 'project-relative') {
            if (!absolutePathHints.includes(extraHinted.path)) {
              absolutePathHints.push(extraHinted.path);
            }
          } else if (relativePath === undefined) {
            relativePath = extraHinted.path;
          }
        }
      }
      if (draftMutation.referenceElementSource !== null) {
        refPrefetched = await reverseMap(resolution, draftMutation.referenceElementSource, local);
        const extraHinted = normalizeLocationPath(resolution, refPrefetched.location);
        if (extraHinted !== null) {
          if (extraHinted.kind !== 'project-relative') {
            if (!absolutePathHints.includes(extraHinted.path)) {
              absolutePathHints.push(extraHinted.path);
            }
          } else if (relativePath === undefined) {
            relativePath = extraHinted.path;
          }
        }
      }
    }

    // 3) projectRoot 확정
    const rootResolution = await resolution.rootResolver.resolve({
      origin: input.origin,
      absolutePathHints,
      ...(relativePath === undefined ? {} : { relativePath }),
      ...(input.sourcePathHints === undefined ? {} : { sourcePathHints: input.sourcePathHints }),
    });
    const projectRoot = rootResolution.projectRoot;
    const context: TargetContext = { rootResolution, local, scanBudget };
    const resolved = await resolveTarget(resolution, target, context, warnings, first);
    const { verification } = resolved;
    const { componentChain } = resolved.reactTarget;

    // 7) 사용자 컴포넌트 노드 definitionLocation(§6.6.6) — 정규화·역매핑된 좌표 기준
    await attachDefinitionLocation(
      resolution,
      { ...target, location: resolved.location },
      componentChain,
      projectRoot,
      warnings,
    );

    // 8) dom_move 복수 좌표 역매핑(INT-20261215-140844)
    let mutation: DomMoveMutation | undefined;
    if (draftMutation !== undefined) {
      const movedElementSource = await resolveSingleLocation(
        resolution,
        draftMutation.movedElementSource,
        projectRoot,
        local,
        scanBudget,
        warnings,
        movedPrefetched,
      );
      const referenceElementSource = await resolveSingleLocation(
        resolution,
        draftMutation.referenceElementSource,
        projectRoot,
        local,
        scanBudget,
        warnings,
        refPrefetched,
      );
      const movedReactTarget = await resolveOptionalReactTarget(
        resolution,
        draftMutation.movedReactTarget,
        projectRoot,
        local,
        scanBudget,
        warnings,
      );
      const referenceReactTarget = await resolveOptionalReactTarget(
        resolution,
        draftMutation.referenceReactTarget,
        projectRoot,
        local,
        scanBudget,
        warnings,
      );
      mutation = {
        ...draftMutation,
        movedElementSource,
        referenceElementSource,
        ...(movedReactTarget === undefined ? {} : { movedReactTarget }),
        ...(referenceReactTarget === undefined ? {} : { referenceReactTarget }),
      };
    }

    const styleReference =
      input.styleReference === undefined
        ? undefined
        : await resolveStyleReference(
            resolution,
            input.styleReference,
            projectRoot,
            local,
            scanBudget,
          );

    // spec §6.1.18·§6.1.19 — 부모 위치 문제는 항목 경고로 섞지 않고 부모 verification 으로만 알린다.
    // parentChange 와 structuredParent 는 같은 부모이므로 한 번만 해석한다.
    const { parentChange, structuredParent } = input;
    const parentTarget = (parentChange ?? structuredParent)?.reactTarget;
    let parentPlace: ParentResolution | undefined;
    if (parentTarget !== undefined) {
      const issues: ChangeWarning[] = [];
      const parent = await resolveTarget(resolution, parentTarget, context, issues);
      const isProtectedParent = issues.some(({ code }) => code === PROTECTED_AREA_WARNING.code);
      parentPlace = {
        reactTarget: parent.reactTarget,
        verification: isProtectedParent
          ? { ...parent.verification, confidence: 'ambiguous' }
          : parent.verification,
      };
    }

    return {
      reactTarget: resolved.reactTarget,
      verification,
      ...(warnings.length === 0 ? {} : { warnings }),
      ...(mutation === undefined ? {} : { mutation }),
      ...(styleReference === undefined ? {} : { styleReference }),
      ...(parentChange === undefined ? {} : { parentChange: { ...parentChange, ...parentPlace } }),
      ...(structuredParent === undefined
        ? {}
        : { structuredParent: { ...structuredParent, ...parentPlace } }),
    };
  };

  const resolveChainNode = async (
    resolution: Resolution,
    node: ComponentNode,
    projectRoot: string | undefined,
    local: boolean,
    scanBudget: NextScanBudget,
  ): Promise<ComponentNode> => {
    if (node.location === undefined) {
      return stripDefinitionLocation(node);
    }
    try {
      const mapped = await remapLocal(
        resolution,
        await reverseMap(resolution, node.location, local),
        projectRoot,
        local,
        scanBudget,
      );
      const normalized = normalizeLocationPath(resolution, mapped.location, projectRoot);
      const candidates =
        normalized !== null && projectRoot !== undefined
          ? await resolveCandidates(normalized, projectRoot, resolution.fs)
          : [];
      const verdict = await judgeProtection(resolution, normalized, candidates, projectRoot);
      return stripDefinitionLocation({
        ...node,
        location: withNormalizedFile(mapped.location, normalized, candidates, projectRoot),
        isUserCode: verdict === 'unknown' ? node.isUserCode : verdict === 'user',
      });
    } catch {
      return stripDefinitionLocation(node);
    }
  };

  return {
    process: async (input) => {
      const originKey = normalizeOriginKey(input.origin);
      const common = {
        id: uuid(),
        createdAt: new Date(now()).toISOString(),
        status: 'pending' as const,
        origin: originKey ?? input.origin,
      };
      let base: PendingChange;
      if (isDomMovePendingChangeDraftInput(input) || isTextChangePendingChangeDraftInput(input)) {
        base = {
          ...input,
          ...common,
        };
      } else {
        // D-06④: 비-extension 클라이언트 방어 — styleRequest 제어문자 제거·trim 후 저장(빈 값이면 키 생략)
        const { styleRequest: rawStyleRequest, structuredRequests, ...rest } = input;
        const styleRequest = normalizeStyleRequest(rawStyleRequest);
        base = {
          ...rest,
          ...(styleRequest === undefined ? {} : { styleRequest }),
          ...(structuredRequests === undefined
            ? {}
            : {
                structuredRequests: structuredRequests.map((request) => ({
                  ...request,
                  text: normalizeStyleRequest(request.text) ?? '',
                })),
              }),
          ...common,
        };
      }
      if (deps.resolution === undefined) {
        return base;
      }
      try {
        const { mutation, styleReference, parentChange, structuredParent, ...commonResolved } =
          await resolveLocations(deps.resolution, input, originKey);
        if (isDomMovePendingChange(base)) {
          return {
            ...base,
            ...commonResolved,
            ...(mutation === undefined ? {} : { mutation }),
          };
        }
        if (isTextChangePendingChange(base)) {
          return {
            ...base,
            ...commonResolved,
          };
        }
        return {
          ...base,
          ...commonResolved,
          ...(styleReference === undefined ? {} : { styleReference }),
          ...(parentChange === undefined ? {} : { parentChange }),
          ...(structuredParent === undefined ? {} : { structuredParent }),
        };
      } catch {
        // NFR-04: 경로 해석 실패는 크래시 없이 입력 그대로 저장
        return base;
      }
    },
    revalidate: async (change) => {
      // NFR-04: 해석 의존성 미주입·예외 시 null(호출부에서 스킵)
      if (deps.resolution === undefined) {
        return null;
      }
      const baseWarnings = (change.warnings ?? []).filter(
        (warning) => !DAEMON_COMPUTED_WARNING_CODES.has(warning.code),
      );
      const draftMutation =
        change.kind === 'dom_move' && change.mutation !== undefined ? change.mutation : undefined;
      const styleFields =
        isDomMovePendingChange(change) || isTextChangePendingChange(change)
          ? {}
          : {
              ...(change.styleReference === undefined
                ? {}
                : { styleReference: change.styleReference }),
              ...(change.parentChange === undefined ? {} : { parentChange: change.parentChange }),
              ...(change.structuredParent === undefined
                ? {}
                : { structuredParent: change.structuredParent }),
            };
      const input: ResolvableChange = {
        origin: change.origin,
        reactTarget: change.reactTarget,
        warnings: baseWarnings,
        ...(draftMutation === undefined ? {} : { kind: 'dom_move', mutation: draftMutation }),
        ...(isTextChangePendingChange(change) ? { kind: 'text_change' } : {}),
        ...(change.sourcePathHints === undefined
          ? {}
          : { sourcePathHints: change.sourcePathHints }),
        ...styleFields,
      };
      try {
        const result = await resolveLocations(
          deps.resolution,
          input,
          normalizeOriginKey(change.origin),
        );
        return {
          reactTarget: result.reactTarget,
          ...(result.verification === undefined ? {} : { verification: result.verification }),
          warnings: result.warnings ?? [],
          ...(result.mutation === undefined ? {} : { mutation: result.mutation }),
          ...(result.styleReference === undefined ? {} : { styleReference: result.styleReference }),
          ...(result.parentChange === undefined ? {} : { parentChange: result.parentChange }),
          ...(result.structuredParent === undefined
            ? {}
            : { structuredParent: result.structuredParent }),
        };
      } catch {
        return null;
      }
    },
  };
};
