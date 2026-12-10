import { isAbsolute, join } from 'node:path';
import {
  PROJECT_ROOTS_FILE_NAME,
  ProjectRootsResponseSchema,
  normalizeOriginKey,
  type ProjectRootBinding,
  type ProjectRootsResponse,
} from '@csspicker/shared';
import type { FsDeps } from '../fs-deps.js';
import type { Logger } from '../logger.js';
import { runtimeDirPath, writePrivateFileAtomic } from '../runtime-file.js';

// spec §6.6.1-3 수동 바인딩(manual-binding) — 메모리 + ~/.csspicker/project-roots.json(0600) 영속.

export type ManualBindingStore = {
  list(): ProjectRootBinding[];
  /** originKey 는 normalizeOriginKey 결과(또는 원시 Origin — 내부에서 정규화). */
  get(origin: string): ProjectRootBinding | undefined;
  /** 실존 절대 디렉터리만 허용(realpath 저장). Origin·경로가 유효하지 않으면 null. */
  set(origin: string, projectRoot: string): Promise<ProjectRootBinding | null>;
  delete(origin: string): Promise<boolean>;
  /** 바인딩 변경(set/delete) 구독 — resolver 캐시 무효화용. 해제 함수 반환. */
  onChange(listener: (originKey: string) => void): () => void;
};

export type ManualBindingStoreOptions = {
  readonly homeDir: string;
  readonly fs: FsDeps;
  readonly logger: Logger;
  readonly now?: () => number;
};

/** 절대경로·실존 디렉터리면 realpath, 아니면 null(상대경로는 cwd 기준 해석 금지 — NFR-03). */
export const resolveExistingDirectory = async (
  fs: Pick<FsDeps, 'exists' | 'stat' | 'realpath'>,
  path: string,
): Promise<string | null> => {
  if (!isAbsolute(path)) {
    return null;
  }
  try {
    if (!(await fs.exists(path)) || !(await fs.stat(path)).isDirectory()) {
      return null;
    }
    return await fs.realpath(path);
  } catch {
    return null;
  }
};

const keyOf = (origin: string): string | null => normalizeOriginKey(origin);

export const createManualBindingStore = async (
  options: ManualBindingStoreOptions,
): Promise<ManualBindingStore> => {
  const now = options.now ?? Date.now;
  const filePath = join(runtimeDirPath(options.homeDir), PROJECT_ROOTS_FILE_NAME);
  const bindings = new Map<string, ProjectRootBinding>();
  const listeners = new Set<(originKey: string) => void>();

  try {
    if (await options.fs.exists(filePath)) {
      const parsed = ProjectRootsResponseSchema.safeParse(
        JSON.parse(await options.fs.readFile(filePath, 'utf8')),
      );
      if (parsed.success) {
        for (const binding of parsed.data.bindings) {
          bindings.set(binding.origin, binding);
        }
      } else {
        options.logger.warn('ignoring invalid project-roots.json');
      }
    }
  } catch (error) {
    options.logger.warn('failed to load project-roots.json', { error });
  }

  // 기록 직렬화 큐 — 각 기록은 실행 시점 메모리 스냅샷을 쓴다(last-write-wins).
  let persistQueue: Promise<void> = Promise.resolve();
  const writeSnapshot = async (): Promise<void> => {
    const content: ProjectRootsResponse = { bindings: [...bindings.values()] };
    await writePrivateFileAtomic(
      options.homeDir,
      PROJECT_ROOTS_FILE_NAME,
      `${JSON.stringify(content, null, 2)}\n`,
      options.fs,
    );
  };
  /** 실패는 경고 로그로 흡수하며 반환 Promise 는 reject 되지 않는다. */
  const persist = (): Promise<void> => {
    persistQueue = persistQueue.then(writeSnapshot).catch((error: unknown) => {
      options.logger.warn('failed to persist project-roots.json', { error });
    });
    return persistQueue;
  };

  const notify = (originKey: string): void => {
    for (const listener of listeners) {
      try {
        listener(originKey);
      } catch (error) {
        options.logger.warn('project-root binding listener failed', { error });
      }
    }
  };

  return {
    list: () => [...bindings.values()].map((binding) => ({ ...binding })),
    get(origin) {
      const key = keyOf(origin);
      const binding = key === null ? undefined : bindings.get(key);
      return binding === undefined ? undefined : { ...binding };
    },
    async set(origin, projectRoot) {
      const key = keyOf(origin);
      const realRoot = await resolveExistingDirectory(options.fs, projectRoot);
      if (key === null || realRoot === null) {
        return null;
      }
      const binding: ProjectRootBinding = {
        origin: key,
        projectRoot: realRoot,
        source: 'manual-binding',
        updatedAt: new Date(now()).toISOString(),
      };
      bindings.set(key, binding);
      const persisted = persist();
      notify(key);
      await persisted;
      return { ...binding };
    },
    async delete(origin) {
      const key = keyOf(origin);
      const deleted = key !== null && bindings.delete(key);
      if (key !== null && deleted) {
        const persisted = persist();
        notify(key);
        await persisted;
      }
      return deleted;
    },
    onChange(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
