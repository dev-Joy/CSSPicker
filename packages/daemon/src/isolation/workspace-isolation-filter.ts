import { isAbsolute } from 'node:path';
import type { ChangeWarning, PendingChange } from '@csspicker/shared';
import { syncLocationWithVerification } from '../anchor/code-anchor-verifier.js';
import type { FsDeps } from '../fs-deps.js';
import { normalizeBundlerPath } from '../path/bundler-path-normalizer.js';
import { isWithinRoot, resolveCandidates } from '../path/path-candidates.js';
import { distroFromUncPath, toRuntimePath, type RuntimeEnv } from '../path/wsl-path-bridge.js';
import type { AnchorVerifier } from '../pipeline/change-pipeline.js';

// spec §6.6.5 · FR-12 · AC-09 — GET /changes/pending workspaceRoot 격리 필터(데몬 쿼리 단계).
// 1) workspaceRoot 를 WSL 동치 정규화 + realpath 한 뒤, projectRoot 확정 항목은 동일·상하위 포함 관계만 포함.
// 2) 미확정 항목은 workspaceRoot 하위에 정규화 경로가 실존하고 앵커 재검증이 exact/anchored 일 때만
//    교차 확정(workspace-root-cross-check) 후 포함(갱신분은 updated 로 반환해 store 에 반영), 아니면 제외·미확정 유지.
// 3) workspaceRoot 생략 시에만 전체 + workspace-root-not-provided.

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
  change.verification.rootResolutionSource !== 'unresolved';

export const createWorkspaceIsolationFilter = (
  options: WorkspaceIsolationFilterOptions,
): WorkspaceIsolationFilter => {
  const { fs } = options;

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
        return {
          included: [...changes],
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
        if (isConfirmed(change)) {
          const projectRoot = change.verification.projectRoot;
          // 동일 또는 상위-하위 포함 관계만(타 프로젝트 완전 제외)
          if (isWithinRoot(projectRoot, root) || isWithinRoot(root, projectRoot)) {
            included.push(change);
          }
          continue;
        }
        const confirmed = crossConfirm(change, root);
        if (confirmed !== null) {
          included.push(confirmed);
          updated.push(confirmed);
        }
      }
      return { included, updated };
    },
  };
};
