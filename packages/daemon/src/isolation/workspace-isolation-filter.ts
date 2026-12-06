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

export type IsolationFs = Pick<
  FsDeps,
  'existsSync' | 'realpathSync' | 'readFileSync' | 'readdirSync' | 'statSync'
>;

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
  normalizeWorkspaceRoot(raw: string): string | null;
  apply(changes: readonly PendingChange[], workspaceRoot?: string): WorkspaceIsolationResult;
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

  const parseAbsoluteRuntimePath = (
    raw: string,
    baseRoot?: string,
  ): { readonly isAbsolute: boolean; readonly runtimePath: string | null } => {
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
      if (fs.existsSync(runtime.path)) {
        return { isAbsolute: true, runtimePath: fs.realpathSync(runtime.path) };
      }
    } catch {
      // 권한 거부·경합 → posix.normalize 폴백
    }
    return { isAbsolute: true, runtimePath: normalizeNonExistent(runtime.path) };
  };

  const isOutsideRootAbsolute = (raw: string, baseRoot: string | undefined): boolean => {
    const parsed = parseAbsoluteRuntimePath(raw, baseRoot);
    if (!parsed.isAbsolute) {
      return false;
    }
    if (baseRoot === undefined || parsed.runtimePath === null) {
      return true;
    }
    return !isWithinRoot(parsed.runtimePath, baseRoot);
  };

  const shouldExclude = (change: PendingChange, hasWorkspaceRoot: boolean): boolean => {
    if (change.verification?.reason === 'path-outside-project-root') {
      return true;
    }
    if (isConfirmed(change)) {
      return isOutsideRootAbsolute(
        change.reactTarget.location.file,
        change.verification.projectRoot,
      );
    }
    return (
      !hasWorkspaceRoot && parseAbsoluteRuntimePath(change.reactTarget.location.file).isAbsolute
    );
  };

  const sanitizeMainLocation = (
    location: SourceLocation,
    baseRoot: string | undefined,
  ): SourceLocation => {
    if (location.rawFile === undefined || !isOutsideRootAbsolute(location.rawFile, baseRoot)) {
      return location;
    }
    const { rawFile: _removed, ...rest } = location;
    return rest;
  };

  const sanitizeChainLocation = (
    location: SourceLocation | undefined,
    baseRoot: string | undefined,
  ): SourceLocation | undefined => {
    if (location === undefined) {
      return undefined;
    }
    if (isOutsideRootAbsolute(location.file, baseRoot)) {
      return undefined;
    }
    return sanitizeMainLocation(location, baseRoot);
  };

  const sanitizeComponentNode = (
    node: ComponentNode,
    baseRoot: string | undefined,
  ): ComponentNode => {
    const nextLocation = sanitizeChainLocation(node.location, baseRoot);
    const nextDefinitionLocation = sanitizeChainLocation(node.definitionLocation, baseRoot);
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

  const sanitizeForMcp = (change: PendingChange, baseRoot: string | undefined): PendingChange => {
    const nextLocation = sanitizeMainLocation(change.reactTarget.location, baseRoot);
    let chainChanged = false;
    const nextChain = change.reactTarget.componentChain.map((node) => {
      const nextNode = sanitizeComponentNode(node, baseRoot);
      if (nextNode !== node) {
        chainChanged = true;
      }
      return nextNode;
    });

    let nextVerification = change.verification;
    if (change.verification?.candidateFiles !== undefined) {
      const filtered = change.verification.candidateFiles.filter(
        (file) => !isOutsideRootAbsolute(file, baseRoot),
      );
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

  const normalizeWorkspaceRoot = (raw: string): string | null => {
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
      if (!fs.existsSync(runtimePath.path)) {
        return null;
      }
      const real = fs.realpathSync(runtimePath.path);
      return fs.statSync(real).isDirectory() ? real : null;
    } catch {
      return null;
    }
  };

  /** §6.6.5-2 미확정 항목 교차 확정 + 앵커 재검증. 하위 실존이 아니면 null(제외). */
  const crossConfirm = (change: PendingChange, root: string): PendingChange | null => {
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
    const candidates = resolveCandidates(runtimePath, root, fs);
    if (candidates.length === 0) {
      return null;
    }
    const fingerprint = change.reactTarget.fingerprint;
    const verification = options.verify({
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
    apply(changes, workspaceRoot) {
      if (workspaceRoot === undefined) {
        const included: PendingChange[] = [];
        for (const change of changes) {
          if (shouldExclude(change, false)) {
            continue;
          }
          const baseRoot = isConfirmed(change) ? change.verification.projectRoot : undefined;
          included.push(sanitizeForMcp(change, baseRoot));
        }
        return {
          included,
          updated: [],
          warnings: [{ ...WORKSPACE_ROOT_NOT_PROVIDED_WARNING }],
        };
      }
      const root = normalizeWorkspaceRoot(workspaceRoot);
      if (root === null) {
        return { included: [], updated: [] };
      }
      const included: PendingChange[] = [];
      const updated: PendingChange[] = [];
      for (const change of changes) {
        if (shouldExclude(change, true)) {
          continue;
        }
        if (isConfirmed(change)) {
          const projectRoot = change.verification.projectRoot;
          // 동일 또는 하위 포함 관계만(상위 루트·타 프로젝트 완전 제외)
          if (isWithinRoot(projectRoot, root)) {
            included.push(sanitizeForMcp(change, projectRoot));
          }
          continue;
        }
        const confirmed = crossConfirm(change, root);
        if (confirmed !== null) {
          updated.push(confirmed);
          const confirmedRoot = confirmed.verification?.projectRoot ?? root;
          if (!shouldExclude(confirmed, true)) {
            included.push(sanitizeForMcp(confirmed, confirmedRoot));
          }
        }
      }
      return { included, updated };
    },
  };
};
