import { isAbsolute } from 'node:path';
import {
  ORIGIN_CACHE_TTL_MS,
  normalizeOriginKey,
  type ProjectRootResolutionSource,
  type VerificationReason,
} from '@csspicker/shared';
import type { FsDeps } from '../fs-deps.js';
import { asRealPath, isWithinRoot, resolveCandidates } from '../path/path-candidates.js';
import type { RuntimeEnv } from '../path/wsl-path-bridge.js';
import { isFallbackEligibleCwd } from './cwd-root-guard.js';
import type { ManualBindingStore } from './manual-bindings.js';
import type { CwdQuery } from './os-adapters/types.js';
import { findWorkspaceRoot } from './workspace-root.js';

// spec §6.6.1 · FR-11 — Origin ↔ projectRoot 확정.
// 우선순위: 수동 바인딩 > ① 포트 리스닝 프로세스 cwd(루프백만; 확정 루트 내부 힌트로 정밀화 가능) > ② workspaceRoot 교차 확인 > unresolved.
// 데몬 작업 디렉터리(cwd)는 어떤 단계에서도 사용하지 않는다(NFR-03).
// 표식 루트가 전무하면 포트 cwd 자체를 'port-cwd-fallback'으로 제한적 폴백(홈·루트·홈 조상 제외).

export type ResolverFs = Pick<FsDeps, 'exists' | 'realpath' | 'readFile' | 'readdir' | 'stat'>;

export type ProjectRootResolveInput = {
  readonly origin: string;
  /** 데몬 런타임 형식의 절대경로 힌트(정규화·WSL 변환 완료). */
  readonly absolutePathHints?: readonly string[];
  /** 정규화된 project-relative 경로(교차 확인용). */
  readonly relativePath?: string;
  /** 소비자(MCP)가 전달한 워크스페이스 루트(절대경로). */
  readonly workspaceRoot?: string;
};

export type ProjectRootResolution = {
  /** realpath 완료 절대경로. */
  readonly projectRoot?: string;
  readonly source: ProjectRootResolutionSource;
  readonly reason?: VerificationReason;
};

export type ProjectRootResolver = {
  resolve(input: ProjectRootResolveInput): Promise<ProjectRootResolution>;
  /** originKey(또는 원시 Origin) 단위, 생략 시 전체 포트 조회 캐시 무효화. */
  invalidate(origin?: string): void;
};

export type ProjectRootResolverOptions = {
  readonly manual: ManualBindingStore;
  readonly cwdQuery: CwdQuery;
  readonly fs: ResolverFs;
  /** 폴백 가드의 홈 대조 기준(주입값만 사용, os.homedir() 직접 호출 금지). */
  readonly homeDir: string;
  readonly runtime: RuntimeEnv;
  readonly now?: () => number;
  readonly ttlMs?: number;
};

const UNRESOLVED: ProjectRootResolution = Object.freeze({ source: 'unresolved' });

/** normalizeOriginKey 결과가 루프백(`http://127.0.0.1:<port>`)이면 포트, 아니면 null. */
export const loopbackPortOf = (originKey: string): number | null => {
  try {
    const url = new URL(originKey);
    if (url.hostname !== '127.0.0.1') {
      return null;
    }
    const port = Number(url.port);
    return Number.isInteger(port) && port >= 1 && port <= 65_535 ? port : null;
  } catch {
    return null;
  }
};

const realDirectory = async (fs: ResolverFs, path: string): Promise<string | null> => {
  if (!isAbsolute(path)) {
    return null;
  }
  try {
    if (!(await fs.exists(path))) {
      return null;
    }
    const real = await fs.realpath(path);
    return (await fs.stat(real)).isDirectory() ? real : null;
  } catch {
    return null;
  }
};

type CacheEntry = { readonly value: ProjectRootResolution | null; readonly expiresAt: number };

export const createProjectRootResolver = (
  options: ProjectRootResolverOptions,
): ProjectRootResolver => {
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? ORIGIN_CACHE_TTL_MS;
  const { fs } = options;
  const portCache = new Map<string, CacheEntry>();

  const invalidate = (origin?: string): void => {
    if (origin === undefined) {
      portCache.clear();
      return;
    }
    const key = normalizeOriginKey(origin) ?? origin;
    portCache.delete(key);
  };
  options.manual.onChange((originKey) => invalidate(originKey));

  const fromManual = async (originKey: string): Promise<ProjectRootResolution | null> => {
    const binding = options.manual.get(originKey);
    if (binding === undefined) {
      return null;
    }
    const root = await realDirectory(fs, binding.projectRoot);
    return root === null ? null : { projectRoot: root, source: 'manual-binding' };
  };

  const fromAbsoluteHints = async (
    hints: readonly string[],
    baseRoot: string,
  ): Promise<ProjectRootResolution | null> => {
    for (const hint of hints) {
      if (!isAbsolute(hint)) {
        continue;
      }
      try {
        if (!(await fs.exists(hint))) {
          continue;
        }
        const real = await fs.realpath(hint);
        if (!isWithinRoot(asRealPath(real), asRealPath(baseRoot))) {
          continue;
        }
        const root = await findWorkspaceRoot(real, fs);
        if (root !== null && isWithinRoot(asRealPath(root), asRealPath(baseRoot))) {
          return { projectRoot: root, source: 'absolute-path-walkup' };
        }
      } catch {
        // 권한 거부·경합 → 다음 힌트
      }
    }
    return null;
  };

  const fromPortQuery = async (
    originKey: string,
    port: number,
  ): Promise<ProjectRootResolution | null> => {
    const cached = portCache.get(originKey);
    if (cached !== undefined && cached.expiresAt > now()) {
      return cached.value;
    }
    let value: ProjectRootResolution | null = null;
    try {
      const result = await options.cwdQuery(port);
      const cwd = result === null ? null : await realDirectory(fs, result.cwd);
      const markerRoot = cwd === null ? null : await findWorkspaceRoot(cwd, fs);
      if (result !== null && markerRoot !== null) {
        value = { projectRoot: markerRoot, source: result.source };
      } else if (
        result !== null &&
        cwd !== null &&
        (await isFallbackEligibleCwd(cwd, {
          fs,
          homeDir: options.homeDir,
          runtime: options.runtime,
        }))
      ) {
        value = { projectRoot: cwd, source: 'port-cwd-fallback' };
      }
    } catch {
      value = null;
    }
    portCache.set(originKey, { value, expiresAt: now() + ttlMs });
    return value;
  };

  const fromWorkspaceCrossCheck = async (
    workspaceRoot: string | undefined,
    relativePath: string | undefined,
  ): Promise<ProjectRootResolution | null> => {
    if (workspaceRoot === undefined || relativePath === undefined || relativePath === '') {
      return null;
    }
    const root = await realDirectory(fs, workspaceRoot);
    if (root === null) {
      return null;
    }
    const candidates = await resolveCandidates(
      { path: relativePath, kind: 'project-relative' },
      root,
      fs,
    );
    return candidates.length === 1
      ? { projectRoot: root, source: 'workspace-root-cross-check' }
      : null;
  };

  return {
    invalidate,
    async resolve(input) {
      const originKey = normalizeOriginKey(input.origin);
      if (originKey === null) {
        return { ...UNRESOLVED, reason: 'non-local-origin' };
      }
      const manual = await fromManual(originKey);
      if (manual !== null) {
        return manual;
      }
      const port = loopbackPortOf(originKey);
      if (port === null) {
        // E-07: 비로컬 Origin 은 수동 바인딩만 확인
        return { ...UNRESOLVED, reason: 'non-local-origin' };
      }
      const portRoot = await fromPortQuery(originKey, port);
      if (portRoot !== null && portRoot.projectRoot !== undefined) {
        return (
          (await fromAbsoluteHints(input.absolutePathHints ?? [], portRoot.projectRoot)) ?? portRoot
        );
      }
      return (await fromWorkspaceCrossCheck(input.workspaceRoot, input.relativePath)) ?? UNRESOLVED;
    },
  };
};
