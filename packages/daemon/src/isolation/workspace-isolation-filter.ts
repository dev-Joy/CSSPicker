import { isAbsolute, join, posix } from 'node:path';
import {
  isDomMovePendingChange,
  isProtectedArea,
  isTextChangePendingChange,
  type ChangeWarning,
  type ComponentNode,
  type DomMoveMutation,
  type ParentResolution,
  type PendingChange,
  type ReactTarget,
  type SourceAnchorVerification,
  type SourceLocation,
} from '@csspicker/shared';
import { syncLocationWithVerification } from '../anchor/code-anchor-verifier.js';
import type { FsDeps } from '../fs-deps.js';
import { normalizeBundlerPath } from '../path/bundler-path-normalizer.js';
import { asRealPath, isWithinRoot, resolveCandidates } from '../path/path-candidates.js';
import { hasParentSegment, toPosixRelative } from '../path/path-relative.js';
import { distroFromUncPath, toRuntimePath, type RuntimeEnv } from '../path/wsl-path-bridge.js';
import type { AnchorVerifier } from '../pipeline/change-pipeline.js';

// spec §6.6.5 · FR-12 · AC-09 — GET /changes/pending workspaceRoot 격리 필터(데몬 쿼리 단계).
// 1) workspaceRoot 를 WSL 동치 정규화 + realpath 한 뒤, projectRoot 확정 항목은 동일·하위 포함 관계만 포함(상위 루트 제외).
// 2) 미확정 항목은 workspaceRoot 하위에 정규화 경로가 실존하고 앵커 재검증이 exact/anchored 일 때만
//    교차 확정(workspace-root-cross-check) 후 포함(갱신분은 updated 로 반환해 store 에 반영), 아니면 제외·미확정 유지.
// 3) workspaceRoot 생략 시에만 전체 + workspace-root-not-provided.
// 4) FR-5: 루트 밖 경로 항목은 MCP 결과에서 제외하고, 보조 필드(rawFile·componentChain·definitionLocation·candidateFiles)의
//    루트 밖 경로(절대경로·`..` 탈출·symlink realpath 탈출)는 사본에서 제거한다.

export const WORKSPACE_ROOT_NOT_PROVIDED_WARNING: ChangeWarning = Object.freeze({
  code: 'workspace-root-not-provided',
  message: 'workspaceRoot was not provided; returning changes from all projects',
});

export type IsolationFs = Pick<FsDeps, 'exists' | 'realpath' | 'readFile' | 'readdir' | 'stat'>;

export type WorkspaceIsolationFilterOptions = {
  readonly fs: IsolationFs;
  readonly verify: AnchorVerifier;
  readonly runtime: RuntimeEnv;
  readonly wslDistro?: string;
};

export type WorkspaceIsolationResult = {
  /** 포함 항목(교차 확정 항목은 갱신본). 입력 순서 유지. */
  readonly included: PendingChange[];
  /** 교차 확정으로 reactTarget·verification 이 바뀐 항목(store 반영 대상). */
  readonly updated: PendingChange[];
  readonly warnings?: ChangeWarning[];
};

export type WorkspaceIsolationFilter = {
  /** 소비자 workspaceRoot → 데몬 런타임 형식 realpath 디렉터리. 해석 불가면 null. */
  normalizeWorkspaceRoot(raw: string): Promise<string | null>;
  apply(
    changes: readonly PendingChange[],
    workspaceRoot?: string,
  ): Promise<WorkspaceIsolationResult>;
};

/** §6.1.18·§6.1.19 — 항목에 붙은 부모 위치(`parentChange`·`structuredParent`). */
const parentsOf = (change: PendingChange): ParentResolution[] =>
  isDomMovePendingChange(change) || isTextChangePendingChange(change)
    ? []
    : [change.parentChange, change.structuredParent].filter((parent) => parent !== undefined);

const locationsOf = (change: PendingChange): SourceLocation[] => {
  const locations: SourceLocation[] = [change.reactTarget.location];
  if (isDomMovePendingChange(change)) {
    const { movedElementSource, referenceElementSource, movedReactTarget, referenceReactTarget } =
      change.mutation;
    if (movedElementSource !== null) {
      locations.push(movedElementSource);
    }
    if (referenceElementSource !== null) {
      locations.push(referenceElementSource);
    }
    if (movedReactTarget !== undefined) {
      locations.push(movedReactTarget.location);
    }
    if (referenceReactTarget !== undefined) {
      locations.push(referenceReactTarget.location);
    }
  } else if (!isTextChangePendingChange(change)) {
    locations.push(...parentsOf(change).map(({ reactTarget }) => reactTarget.location));
  }
  return locations;
};

const isConfirmed = (
  change: PendingChange,
): change is PendingChange & {
  verification: { projectRoot: string };
} =>
  change.verification?.projectRoot !== undefined &&
  change.verification.projectRoot.trim() !== '' &&
  change.verification.rootResolutionSource !== 'unresolved';

const TURBOPACK_SCHEME_PREFIX = /^turbopack:\/\//i;
const ABSOLUTE_SCHEME_PREFIX =
  /^(?:file:\/\/|about:\/\/react\/server\/|rsc:\/\/react\/server\/|webpack-internal:\/\/)/i;
const WINDOWS_DRIVE_PREFIX = /^[A-Za-z]:[\\/]/;
const UNC_PATH_PREFIX = /^[\\/]{2}[^\\/]/;

const looksLikeAbsolutePath = (raw: string): boolean => {
  const trimmed = raw.trim();
  if (trimmed === '') {
    return false;
  }
  const candidate = trimmed.replace(TURBOPACK_SCHEME_PREFIX, '');
  if (candidate === '') {
    return false;
  }
  return (
    ABSOLUTE_SCHEME_PREFIX.test(candidate) ||
    candidate.startsWith('/@fs/') ||
    WINDOWS_DRIVE_PREFIX.test(candidate) ||
    UNC_PATH_PREFIX.test(candidate) ||
    candidate.startsWith('/') ||
    isAbsolute(candidate)
  );
};

const normalizeNonExistent = (path: string): string => {
  const slash = path.replace(/\\/g, '/');
  if (slash.startsWith('//') && !slash.startsWith('///')) {
    return `//${posix.normalize(slash.slice(2)).replace(/^\/+/, '')}`;
  }
  return posix.normalize(slash);
};

export const createWorkspaceIsolationFilter = (
  options: WorkspaceIsolationFilterOptions,
): WorkspaceIsolationFilter => {
  const { fs } = options;

  const parseAbsoluteRuntimePath = async (
    raw: string,
    baseRoot?: string,
  ): Promise<{ readonly isAbsolute: boolean; readonly runtimePath: string | null }> => {
    const normalized = normalizeBundlerPath(raw);
    if (normalized === null) {
      return looksLikeAbsolutePath(raw)
        ? { isAbsolute: true, runtimePath: null }
        : { isAbsolute: false, runtimePath: null };
    }
    if (normalized.kind === 'project-relative') {
      return { isAbsolute: false, runtimePath: null };
    }
    const distro =
      options.wslDistro ?? (baseRoot === undefined ? undefined : distroFromUncPath(baseRoot));
    const runtime = toRuntimePath(normalized, options.runtime, distro);
    if (runtime === null) {
      return { isAbsolute: true, runtimePath: null };
    }
    try {
      if (await fs.exists(runtime.path)) {
        return { isAbsolute: true, runtimePath: await fs.realpath(runtime.path) };
      }
    } catch {
      // 권한 거부·경합 → posix.normalize 폴백
    }
    return { isAbsolute: true, runtimePath: normalizeNonExistent(runtime.path) };
  };

  /**
   * `apply` 1회 호출 안에서 항목 수(최대 100)·보조 필드가 같은 경로를 반복 stat 하지 않도록
   * 경로 파싱 결과를 메모이즈한다.
   */
  const createParseCache = (): ((
    raw: string,
    baseRoot?: string,
  ) => Promise<{ readonly isAbsolute: boolean; readonly runtimePath: string | null }>) => {
    const memo = new Map<
      string,
      Promise<{ readonly isAbsolute: boolean; readonly runtimePath: string | null }>
    >();
    return (raw, baseRoot) => {
      const key = `${baseRoot ?? ''}\0${raw}`;
      const cached = memo.get(key);
      if (cached !== undefined) {
        return cached;
      }
      const pending = parseAbsoluteRuntimePath(raw, baseRoot);
      memo.set(key, pending);
      return pending;
    };
  };

  type ParsedRuntimePath = { readonly isAbsolute: boolean; readonly runtimePath: string | null };

  const isOutsideRootAbsolute = (
    parsed: ParsedRuntimePath,
    baseRoot: string | undefined,
  ): boolean => {
    if (!parsed.isAbsolute) {
      return false;
    }
    if (baseRoot === undefined || parsed.runtimePath === null) {
      return true;
    }
    return !isWithinRoot(asRealPath(parsed.runtimePath), asRealPath(baseRoot));
  };

  type RebaseContext = {
    readonly projectRoot: string | undefined;
    readonly workspaceRoot: string | undefined;
    readonly parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>;
  };

  type RebaseOutcome =
    | { readonly kind: 'rebased'; readonly file: string }
    | { readonly kind: 'unchanged'; readonly file: string }
    | { readonly kind: 'outside' };

  /**
   * FR-05-2 · AC-04 — 보조 필드(rawFile·candidateFiles)가 루트 밖인지 판정한다.
   * 상대경로는 projectRoot 기준 realpath(symlink) 탈출을 검사하되, 경계는 definitionLocation
   * 재계산(`rebaseForWorkspaceRoot`)과 동일하게 workspaceRoot 우선(지정/교차확정 모드)이다.
   */
  const isAuxiliaryFileOutside = async (file: string, ctx: RebaseContext): Promise<boolean> => {
    if (hasParentSegment(file)) {
      return true;
    }
    const parsed = await ctx.parse(file, ctx.projectRoot);
    if (isOutsideRootAbsolute(parsed, ctx.projectRoot)) {
      return true;
    }
    const projectRoot = ctx.projectRoot;
    if (projectRoot === undefined || parsed.isAbsolute) {
      return false;
    }
    // 생략 모드에서는 경계가 projectRoot 뿐이고, 지정/교차확정 모드에서는 workspaceRoot 내부
    // (모노레포 형제 패키지 symlink 포함)면 허용한다.
    const boundary = ctx.workspaceRoot ?? projectRoot;
    // node:path.join 은 Windows 에서 '\' 를 만들므로 응답 경로 조합에는 posix.join 을 쓴다.
    const reparsed = await ctx.parse(posix.join(projectRoot, file), projectRoot);
    return (
      reparsed.isAbsolute &&
      (reparsed.runtimePath === null ||
        !isWithinRoot(asRealPath(reparsed.runtimePath), asRealPath(boundary)))
    );
  };

  /**
   * FR-03~FR-06 · INT-20261206-190003 D-02 — projectRoot 기준 상대경로(file)를 workspaceRoot 기준
   * '/'-구분자 상대경로로 재계산한다. `..` 탈출·절대경로 realpath 경계 이탈은 outside.
   */
  const rebaseForWorkspaceRoot = async (
    file: string,
    ctx: RebaseContext,
  ): Promise<RebaseOutcome> => {
    if (hasParentSegment(file)) {
      return { kind: 'outside' };
    }
    const parsed = await ctx.parse(file, ctx.projectRoot ?? ctx.workspaceRoot);
    if (parsed.isAbsolute) {
      if (ctx.workspaceRoot === undefined) {
        return { kind: 'unchanged', file };
      }
      if (
        parsed.runtimePath === null ||
        !isWithinRoot(asRealPath(parsed.runtimePath), asRealPath(ctx.workspaceRoot))
      ) {
        return { kind: 'outside' };
      }
      const rebased = toPosixRelative(ctx.workspaceRoot, parsed.runtimePath);
      // 방어적 하드닝: 재계산 결과에 상위 탈출 세그먼트가 남으면 루트 밖으로 판정한다.
      if (hasParentSegment(rebased)) {
        return { kind: 'outside' };
      }
      return rebased === file ? { kind: 'unchanged', file } : { kind: 'rebased', file: rebased };
    }
    const { projectRoot, workspaceRoot } = ctx;
    if (projectRoot === undefined) {
      return { kind: 'unchanged', file };
    }
    if (workspaceRoot === undefined) {
      // workspaceRoot 생략 모드: 경계는 projectRoot 뿐이므로 상대경로도 symlink realpath 탈출을 재검증한다.
      const reparsed = await ctx.parse(join(projectRoot, file), projectRoot);
      if (
        reparsed.isAbsolute &&
        (reparsed.runtimePath === null ||
          !isWithinRoot(asRealPath(reparsed.runtimePath), asRealPath(projectRoot)))
      ) {
        return { kind: 'outside' };
      }
      return { kind: 'unchanged', file };
    }
    if (!isWithinRoot(asRealPath(projectRoot), asRealPath(workspaceRoot))) {
      return { kind: 'outside' };
    }
    const prefix = toPosixRelative(workspaceRoot, projectRoot);
    const posixFile = file.replace(/\\/g, '/');
    // node:path.join 은 Windows 에서 '\' 를 만들므로 응답 경로 조합에는 posix.join 을 쓴다.
    const candidate = prefix === '' ? posixFile : posix.join(prefix, posixFile);
    // 방어적 하드닝: 조합 결과에 상위 탈출 세그먼트가 남으면 루트 밖으로 판정한다.
    if (hasParentSegment(candidate)) {
      return { kind: 'outside' };
    }
    // 실존 파일(symlink 포함)은 realpath 가 workspaceRoot 밖을 가리키면 strip/제외한다(E-05 · R-04).
    const reparsed = await ctx.parse(join(workspaceRoot, candidate), workspaceRoot);
    if (
      reparsed.isAbsolute &&
      (reparsed.runtimePath === null ||
        !isWithinRoot(asRealPath(reparsed.runtimePath), asRealPath(workspaceRoot)))
    ) {
      return { kind: 'outside' };
    }
    return candidate === file ? { kind: 'unchanged', file } : { kind: 'rebased', file: candidate };
  };

  const shouldExclude = async (
    change: PendingChange,
    hasWorkspaceRoot: boolean,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<boolean> => {
    if (
      [change, ...parentsOf(change)].some(
        ({ verification }) => verification?.reason === 'path-outside-project-root',
      )
    ) {
      return true;
    }
    const confirmed = isConfirmed(change);
    const baseRoot = confirmed ? change.verification.projectRoot : undefined;
    for (const location of locationsOf(change)) {
      // E-06: workspaceRoot 유무와 무관하게 상대 `..` 탈출 주 위치는 제외한다(D-05).
      if (hasParentSegment(location.file)) {
        return true;
      }
      if (confirmed) {
        if (isOutsideRootAbsolute(await parse(location.file, baseRoot), baseRoot)) {
          return true;
        }
      } else {
        const parsed = await parse(location.file);
        if (!hasWorkspaceRoot && parsed.isAbsolute) {
          return true;
        }
      }
    }
    return false;
  };

  const sanitizeMainLocation = async (
    location: SourceLocation,
    ctx: RebaseContext,
  ): Promise<SourceLocation | null> => {
    const outcome = await rebaseForWorkspaceRoot(location.file, ctx);
    if (outcome.kind === 'outside') {
      return null;
    }
    const rebased: SourceLocation =
      outcome.kind === 'rebased' ? { ...location, file: outcome.file } : location;
    if (location.rawFile === undefined) {
      return rebased;
    }
    // 상대 `..` 탈출·symlink realpath 탈출은 절대경로 판정에 잡히지 않으므로 함께 판정해 strip 한다(E-05 · R-04).
    if (!(await isAuxiliaryFileOutside(location.rawFile, ctx))) {
      return rebased;
    }
    const { rawFile: _removed, ...rest } = rebased;
    return rest;
  };

  const sanitizeChainLocation = async (
    location: SourceLocation | undefined,
    ctx: RebaseContext,
  ): Promise<SourceLocation | undefined> => {
    if (location === undefined) {
      return undefined;
    }
    if (isOutsideRootAbsolute(await ctx.parse(location.file, ctx.projectRoot), ctx.projectRoot)) {
      return undefined;
    }
    const sanitized = await sanitizeMainLocation(location, ctx);
    return sanitized === null ? undefined : sanitized;
  };

  const sanitizeComponentNode = async (
    node: ComponentNode,
    ctx: RebaseContext,
  ): Promise<ComponentNode> => {
    const nextLocation = await sanitizeChainLocation(node.location, ctx);
    const nextDefinitionLocation = await sanitizeChainLocation(node.definitionLocation, ctx);
    if (nextLocation === node.location && nextDefinitionLocation === node.definitionLocation) {
      return node;
    }
    const { location: _loc, definitionLocation: _def, ...rest } = node;
    return {
      ...rest,
      ...(nextLocation === undefined ? {} : { location: nextLocation }),
      ...(nextDefinitionLocation === undefined
        ? {}
        : { definitionLocation: nextDefinitionLocation }),
    };
  };

  const sanitizeSubReactTarget = async (
    target: ReactTarget,
    ctx: RebaseContext,
  ): Promise<ReactTarget | null> => {
    const nextLocation = await sanitizeMainLocation(target.location, ctx);
    if (nextLocation === null) {
      return null;
    }
    let chainChanged = false;
    const nextChain: ComponentNode[] = [];
    for (const node of target.componentChain) {
      const nextNode = await sanitizeComponentNode(node, ctx);
      if (nextNode !== node) {
        chainChanged = true;
      }
      nextChain.push(nextNode);
    }
    if (nextLocation === target.location && !chainChanged) {
      return target;
    }
    return {
      ...target,
      location: nextLocation,
      ...(chainChanged ? { componentChain: nextChain } : {}),
    };
  };

  const sanitizeVerification = async (
    verification: SourceAnchorVerification | undefined,
    ctx: RebaseContext,
  ): Promise<SourceAnchorVerification | undefined> => {
    if (verification === undefined) {
      return verification;
    }
    let next: SourceAnchorVerification = verification;
    if (verification.candidateFiles !== undefined) {
      const filtered: string[] = [];
      for (const file of verification.candidateFiles) {
        if (!(await isAuxiliaryFileOutside(file, ctx))) {
          filtered.push(file);
        }
      }
      if (filtered.length !== verification.candidateFiles.length) {
        const { candidateFiles: _removed, ...rest } = verification;
        next = filtered.length === 0 ? rest : { ...verification, candidateFiles: filtered };
      }
    }
    if (verification.resolvedRelativeFile !== undefined) {
      const outcome = await rebaseForWorkspaceRoot(verification.resolvedRelativeFile, ctx);
      if (outcome.kind === 'outside') {
        const { resolvedRelativeFile: _removed, ...rest } = next;
        next = rest;
      } else if (outcome.kind === 'rebased') {
        next = { ...next, resolvedRelativeFile: outcome.file };
      }
    }
    return next;
  };

  /** 부모 위치를 응답용으로 다시 계산한다. 루트 밖이면 null(항목 제외). */
  const sanitizeParent = async <T extends ParentResolution>(
    parent: T | undefined,
    ctx: RebaseContext,
  ): Promise<T | undefined | null> => {
    if (parent === undefined) {
      return undefined;
    }
    const reactTarget = await sanitizeSubReactTarget(parent.reactTarget, ctx);
    if (reactTarget === null) {
      return null;
    }
    const verification = await sanitizeVerification(parent.verification, ctx);
    if (reactTarget === parent.reactTarget && verification === parent.verification) {
      return parent;
    }
    return { ...parent, reactTarget, ...(verification === undefined ? {} : { verification }) };
  };

  const sanitizeForMcp = async (
    change: PendingChange,
    ctx: RebaseContext,
  ): Promise<PendingChange | null> => {
    const nextLocation = await sanitizeMainLocation(change.reactTarget.location, ctx);
    if (nextLocation === null) {
      return null;
    }
    let chainChanged = false;
    const nextChain: ComponentNode[] = [];
    for (const node of change.reactTarget.componentChain) {
      const nextNode = await sanitizeComponentNode(node, ctx);
      if (nextNode !== node) {
        chainChanged = true;
      }
      nextChain.push(nextNode);
    }

    const nextVerification = await sanitizeVerification(change.verification, ctx);

    if (isDomMovePendingChange(change)) {
      const { mutation } = change;
      const nextMovedSource =
        mutation.movedElementSource === null
          ? null
          : await sanitizeMainLocation(mutation.movedElementSource, ctx);
      if (mutation.movedElementSource !== null && nextMovedSource === null) {
        return null;
      }
      const nextRefSource =
        mutation.referenceElementSource === null
          ? null
          : await sanitizeMainLocation(mutation.referenceElementSource, ctx);
      if (mutation.referenceElementSource !== null && nextRefSource === null) {
        return null;
      }
      let nextMovedTarget = mutation.movedReactTarget;
      if (mutation.movedReactTarget !== undefined) {
        const sanitizedTarget = await sanitizeSubReactTarget(mutation.movedReactTarget, ctx);
        if (sanitizedTarget === null) {
          return null;
        }
        nextMovedTarget = sanitizedTarget;
      }
      let nextRefTarget = mutation.referenceReactTarget;
      if (mutation.referenceReactTarget !== undefined) {
        const sanitizedTarget = await sanitizeSubReactTarget(mutation.referenceReactTarget, ctx);
        if (sanitizedTarget === null) {
          return null;
        }
        nextRefTarget = sanitizedTarget;
      }
      const mutationChanged =
        nextMovedSource !== mutation.movedElementSource ||
        nextRefSource !== mutation.referenceElementSource ||
        nextMovedTarget !== mutation.movedReactTarget ||
        nextRefTarget !== mutation.referenceReactTarget;

      if (
        nextLocation === change.reactTarget.location &&
        !chainChanged &&
        nextVerification === change.verification &&
        !mutationChanged
      ) {
        return change;
      }

      const nextMutation: DomMoveMutation = mutationChanged
        ? {
            ...mutation,
            movedElementSource: nextMovedSource,
            referenceElementSource: nextRefSource,
            ...(nextMovedTarget === undefined ? {} : { movedReactTarget: nextMovedTarget }),
            ...(nextRefTarget === undefined ? {} : { referenceReactTarget: nextRefTarget }),
          }
        : mutation;

      return {
        ...change,
        reactTarget: {
          ...change.reactTarget,
          location: nextLocation,
          ...(chainChanged ? { componentChain: nextChain } : {}),
        },
        mutation: nextMutation,
        ...(nextVerification === undefined ? {} : { verification: nextVerification }),
      };
    }

    if (isTextChangePendingChange(change)) {
      if (
        nextLocation === change.reactTarget.location &&
        !chainChanged &&
        nextVerification === change.verification
      ) {
        return change;
      }
      return {
        ...change,
        reactTarget: {
          ...change.reactTarget,
          location: nextLocation,
          ...(chainChanged ? { componentChain: nextChain } : {}),
        },
        ...(nextVerification === undefined ? {} : { verification: nextVerification }),
      };
    }

    const reference = change.styleReference;
    let nextReference = reference;
    if (reference !== undefined && reference.location !== null) {
      // spec §6.1.17 — 기준 위치 문제로 항목을 제외하지 않고 위치만 지운다.
      const location =
        reference.location.source === 'unresolved' || hasParentSegment(reference.location.file)
          ? null
          : ((await sanitizeChainLocation(reference.location, ctx)) ?? null);
      if (location !== reference.location) {
        nextReference = { ...reference, location };
      }
    }

    const nextParent = await sanitizeParent(change.parentChange, ctx);
    const nextStructuredParent = await sanitizeParent(change.structuredParent, ctx);
    if (nextParent === null || nextStructuredParent === null) {
      return null;
    }

    if (
      nextLocation === change.reactTarget.location &&
      !chainChanged &&
      nextVerification === change.verification &&
      nextReference === reference &&
      nextParent === change.parentChange &&
      nextStructuredParent === change.structuredParent
    ) {
      return change;
    }

    return {
      ...change,
      reactTarget: {
        ...change.reactTarget,
        location: nextLocation,
        ...(chainChanged ? { componentChain: nextChain } : {}),
      },
      ...(nextVerification === undefined ? {} : { verification: nextVerification }),
      ...(nextReference === undefined ? {} : { styleReference: nextReference }),
      ...(nextParent === undefined ? {} : { parentChange: nextParent }),
      ...(nextStructuredParent === undefined ? {} : { structuredParent: nextStructuredParent }),
    };
  };

  const normalizeWorkspaceRoot = async (raw: string): Promise<string | null> => {
    const normalized = normalizeBundlerPath(raw.trim());
    if (normalized === null || normalized.kind === 'project-relative') {
      // 상대경로는 데몬 작업 디렉터리 기준 해석이 되므로 거부(NFR-03)
      return null;
    }
    const distro = options.wslDistro ?? distroFromUncPath(normalized.path);
    const runtimePath = toRuntimePath(normalized, options.runtime, distro);
    if (runtimePath === null || !isAbsolute(runtimePath.path)) {
      return null;
    }
    try {
      if (!(await fs.exists(runtimePath.path))) {
        return null;
      }
      const real = await fs.realpath(runtimePath.path);
      return (await fs.stat(real)).isDirectory() ? real : null;
    } catch {
      return null;
    }
  };

  /** 하위 실존 후보로 앵커를 다시 검증한다. 하위에 없거나 단일 확정이 아니면 null. */
  const confirmTarget = async (
    { location, fingerprint }: ReactTarget,
    root: string,
  ): Promise<SourceAnchorVerification | null> => {
    if (location.source === 'unresolved') {
      return null;
    }
    const normalized = normalizeBundlerPath(location.file);
    const runtimePath =
      normalized === null
        ? null
        : toRuntimePath(normalized, options.runtime, options.wslDistro ?? distroFromUncPath(root));
    if (runtimePath === null) {
      return null;
    }
    const candidates = await resolveCandidates(runtimePath, root, fs);
    if (candidates.length === 0) {
      return null;
    }
    const verification = await options.verify({
      candidates,
      projectRoot: root,
      rootResolution: { projectRoot: root, source: 'workspace-root-cross-check' },
      location,
      ...(fingerprint === undefined ? {} : { fingerprint }),
    });
    // 추측 금지(§6.6.1-2 "유일하게 실존하면 확정"): 앵커가 단일 파일로 확정(exact/anchored)할 때만 교차 확정.
    // ambiguous 면 이 workspaceRoot 에서 제외하고 store 도 바꾸지 않는다(미확정 유지).
    return verification.confidence === 'ambiguous' ? null : verification;
  };

  /** §6.1.18 — 부모만 불확실하면 항목은 두고 부모를 ambiguous 로 둔다. */
  const crossConfirmParent = async (
    { reactTarget }: ParentResolution,
    root: string,
  ): Promise<ParentResolution> => {
    const { location } = reactTarget;
    const verification = await confirmTarget(reactTarget, root);
    if (verification === null || isProtectedArea(verification.resolvedFile ?? '', root)) {
      return {
        reactTarget,
        verification: {
          confidence: 'ambiguous',
          projectRoot: root,
          rootResolutionSource: 'workspace-root-cross-check',
          originalLine: location.line,
          originalColumn: location.column,
          matchCount: 0,
          reason: 'no-fingerprint-match',
        },
      };
    }
    return {
      reactTarget: {
        ...reactTarget,
        location: syncLocationWithVerification(location, verification),
      },
      verification,
    };
  };

  /** §6.6.5-2 미확정 항목 교차 확정 + 앵커 재검증. 하위 실존이 아니면 null(제외). */
  const crossConfirm = async (
    change: PendingChange,
    root: string,
  ): Promise<PendingChange | null> => {
    // E-07: 비로컬 Origin 은 수동 바인딩만 허용 — 교차 확정 대상 아님
    if (change.verification?.reason === 'non-local-origin') {
      return null;
    }
    const verification = await confirmTarget(change.reactTarget, root);
    if (verification === null) {
      return null;
    }
    const confirmed: PendingChange = {
      ...change,
      reactTarget: {
        ...change.reactTarget,
        location: syncLocationWithVerification(change.reactTarget.location, verification),
      },
      verification,
    };
    // parentChange 와 structuredParent 는 같은 부모이므로 한 번만 확인한다(§6.1.19).
    const [parent] = parentsOf(confirmed);
    if (
      isDomMovePendingChange(confirmed) ||
      isTextChangePendingChange(confirmed) ||
      parent === undefined
    ) {
      return confirmed;
    }
    const { parentChange, structuredParent } = confirmed;
    const place = await crossConfirmParent(parent, root);
    return {
      ...confirmed,
      ...(parentChange === undefined ? {} : { parentChange: { ...parentChange, ...place } }),
      ...(structuredParent === undefined
        ? {}
        : { structuredParent: { ...structuredParent, ...place } }),
    };
  };

  return {
    normalizeWorkspaceRoot,
    async apply(changes, workspaceRoot) {
      const parse = createParseCache();
      if (workspaceRoot === undefined) {
        const included: PendingChange[] = [];
        for (const change of changes) {
          if (await shouldExclude(change, false, parse)) {
            continue;
          }
          const projectRoot = isConfirmed(change) ? change.verification.projectRoot : undefined;
          const sanitized = await sanitizeForMcp(change, {
            projectRoot,
            workspaceRoot: undefined,
            parse,
          });
          if (sanitized !== null) {
            included.push(sanitized);
          }
        }
        return {
          included,
          updated: [],
          warnings: [{ ...WORKSPACE_ROOT_NOT_PROVIDED_WARNING }],
        };
      }
      const root = await normalizeWorkspaceRoot(workspaceRoot);
      if (root === null) {
        return { included: [], updated: [] };
      }
      const included: PendingChange[] = [];
      const updated: PendingChange[] = [];
      for (const change of changes) {
        if (await shouldExclude(change, true, parse)) {
          continue;
        }
        if (isConfirmed(change)) {
          const projectRoot = change.verification.projectRoot;
          // 동일 또는 하위 포함 관계만(상위 루트·타 프로젝트 완전 제외)
          if (isWithinRoot(asRealPath(projectRoot), asRealPath(root))) {
            const sanitized = await sanitizeForMcp(change, {
              projectRoot,
              workspaceRoot: root,
              parse,
            });
            if (sanitized !== null) {
              included.push(sanitized);
            }
          }
          continue;
        }
        const confirmed = await crossConfirm(change, root);
        if (confirmed !== null) {
          updated.push(confirmed);
          const confirmedRoot = confirmed.verification?.projectRoot ?? root;
          if (!(await shouldExclude(confirmed, true, parse))) {
            const sanitized = await sanitizeForMcp(confirmed, {
              projectRoot: confirmedRoot,
              workspaceRoot: root,
              parse,
            });
            if (sanitized !== null) {
              included.push(sanitized);
            }
          }
        }
      }
      return { included, updated };
    },
  };
};
