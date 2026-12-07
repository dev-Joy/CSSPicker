import { isAbsolute, posix } from 'node:path';
import type {
  ChangeWarning,
  ComponentNode,
  PendingChange,
  SourceLocation,
} from '@csspicker/shared';
import { syncLocationWithVerification } from '../anchor/code-anchor-verifier.js';
import type { FsDeps } from '../fs-deps.js';
import { normalizeBundlerPath } from '../path/bundler-path-normalizer.js';
import { isWithinRoot, resolveCandidates } from '../path/path-candidates.js';
import { distroFromUncPath, toRuntimePath, type RuntimeEnv } from '../path/wsl-path-bridge.js';
import type { AnchorVerifier } from '../pipeline/change-pipeline.js';

// spec §6.6.5 · FR-12 · AC-09 — GET /changes/pending workspaceRoot 격리 필터(데몬 쿼리 단계).
// 1) workspaceRoot 를 WSL 동치 정규화 + realpath 한 뒤, projectRoot 확정 항목은 동일·하위 포함 관계만 포함(상위 루트 제외).
// 2) 미확정 항목은 workspaceRoot 하위에 정규화 경로가 실존하고 앵커 재검증이 exact/anchored 일 때만
//    교차 확정(workspace-root-cross-check) 후 포함(갱신분은 updated 로 반환해 store 에 반영), 아니면 제외·미확정 유지.
// 3) workspaceRoot 생략 시에만 전체 + workspace-root-not-provided.
// 4) FR-5: 루트 밖 경로 항목은 MCP 결과에서 제외하고, 보조 필드(rawFile·componentChain·candidateFiles)의 루트 밖 절대경로는 사본에서 제거한다.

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
    return !isWithinRoot(parsed.runtimePath, baseRoot);
  };

  const shouldExclude = async (
    change: PendingChange,
    hasWorkspaceRoot: boolean,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<boolean> => {
    if (change.verification?.reason === 'path-outside-project-root') {
      return true;
    }
    if (isConfirmed(change)) {
      const baseRoot = change.verification.projectRoot;
      return isOutsideRootAbsolute(
        await parse(change.reactTarget.location.file, baseRoot),
        baseRoot,
      );
    }
    const parsed = await parse(change.reactTarget.location.file);
    return !hasWorkspaceRoot && parsed.isAbsolute;
  };

  const sanitizeMainLocation = async (
    location: SourceLocation,
    baseRoot: string | undefined,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<SourceLocation> => {
    if (location.rawFile === undefined) {
      return location;
    }
    if (!isOutsideRootAbsolute(await parse(location.rawFile, baseRoot), baseRoot)) {
      return location;
    }
    const { rawFile: _removed, ...rest } = location;
    return rest;
  };

  const sanitizeChainLocation = async (
    location: SourceLocation | undefined,
    baseRoot: string | undefined,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<SourceLocation | undefined> => {
    if (location === undefined) {
      return undefined;
    }
    if (isOutsideRootAbsolute(await parse(location.file, baseRoot), baseRoot)) {
      return undefined;
    }
    return sanitizeMainLocation(location, baseRoot, parse);
  };

  const sanitizeComponentNode = async (
    node: ComponentNode,
    baseRoot: string | undefined,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<ComponentNode> => {
    const nextLocation = await sanitizeChainLocation(node.location, baseRoot, parse);
    const nextDefinitionLocation = await sanitizeChainLocation(
      node.definitionLocation,
      baseRoot,
      parse,
    );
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

  const sanitizeForMcp = async (
    change: PendingChange,
    baseRoot: string | undefined,
    parse: (raw: string, baseRoot?: string) => Promise<ParsedRuntimePath>,
  ): Promise<PendingChange> => {
    const nextLocation = await sanitizeMainLocation(change.reactTarget.location, baseRoot, parse);
    let chainChanged = false;
    const nextChain: ComponentNode[] = [];
    for (const node of change.reactTarget.componentChain) {
      const nextNode = await sanitizeComponentNode(node, baseRoot, parse);
      if (nextNode !== node) {
        chainChanged = true;
      }
      nextChain.push(nextNode);
    }

    let nextVerification = change.verification;
    if (change.verification?.candidateFiles !== undefined) {
      const filtered: string[] = [];
      for (const file of change.verification.candidateFiles) {
        if (!isOutsideRootAbsolute(await parse(file, baseRoot), baseRoot)) {
          filtered.push(file);
        }
      }
      if (filtered.length !== change.verification.candidateFiles.length) {
        if (filtered.length === 0) {
          const { candidateFiles: _removed, ...rest } = change.verification;
          nextVerification = rest;
        } else {
          nextVerification = { ...change.verification, candidateFiles: filtered };
        }
      }
    }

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

  /** §6.6.5-2 미확정 항목 교차 확정 + 앵커 재검증. 하위 실존이 아니면 null(제외). */
  const crossConfirm = async (
    change: PendingChange,
    root: string,
  ): Promise<PendingChange | null> => {
    // E-07: 비로컬 Origin 은 수동 바인딩만 허용 — 교차 확정 대상 아님
    if (change.verification?.reason === 'non-local-origin') {
      return null;
    }
    const location = change.reactTarget.location;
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
    const fingerprint = change.reactTarget.fingerprint;
    const verification = await options.verify({
      candidates,
      projectRoot: root,
      rootResolution: { projectRoot: root, source: 'workspace-root-cross-check' },
      location,
      ...(fingerprint === undefined ? {} : { fingerprint }),
    });
    // 추측 금지(§6.6.1-2 "유일하게 실존하면 확정"): 앵커가 단일 파일로 확정(exact/anchored)할 때만 교차 확정.
    // ambiguous 면 이 workspaceRoot 에서 제외하고 store 도 바꾸지 않는다(미확정 유지).
    if (verification.confidence === 'ambiguous') {
      return null;
    }
    return {
      ...change,
      reactTarget: {
        ...change.reactTarget,
        location: syncLocationWithVerification(location, verification),
      },
      verification,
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
          const baseRoot = isConfirmed(change) ? change.verification.projectRoot : undefined;
          included.push(await sanitizeForMcp(change, baseRoot, parse));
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
          if (isWithinRoot(projectRoot, root)) {
            included.push(await sanitizeForMcp(change, projectRoot, parse));
          }
          continue;
        }
        const confirmed = await crossConfirm(change, root);
        if (confirmed !== null) {
          updated.push(confirmed);
          const confirmedRoot = confirmed.verification?.projectRoot ?? root;
          if (!(await shouldExclude(confirmed, true, parse))) {
            included.push(await sanitizeForMcp(confirmed, confirmedRoot, parse));
          }
        }
      }
      return { included, updated };
    },
  };
};
