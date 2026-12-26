import { join } from 'node:path';
import {
  AGENT_CONFIG_FILE_NAME,
  AgentConfigFileSchema,
  type AgentAdapterId,
  type AgentConfigFile,
  type AgentPreference,
  type DetectedAgent,
} from '@csspicker/shared';
import { applyOwnerOnlyAcl } from '../file-permissions.js';
import type { FsDeps } from '../fs-deps.js';
import type { Logger } from '../logger.js';
import { runtimeDirPath, writePrivateFileAtomic } from '../runtime-file.js';
import { AGENT_PRIORITY } from './adapters.js';

// INT-20261215-140846 FR-02 · NFR-02 — 기본 에이전트 선택 영속(~/.csspicker/agent-config.json, 0600).

export type AgentConfigStore = {
  get(): AgentPreference;
  set(preference: AgentPreference): Promise<void>;
};

export type AgentConfigStoreOptions = {
  readonly homeDir: string;
  readonly fs: FsDeps;
  readonly logger: Logger;
  readonly now?: () => number;
  /** Windows 소유자 전용 ACL 적용(기본 applyOwnerOnlyAcl). */
  readonly restrictAcl?: (path: string) => Promise<void> | void;
};

export const createAgentConfigStore = async (
  options: AgentConfigStoreOptions,
): Promise<AgentConfigStore> => {
  const now = options.now ?? Date.now;
  const filePath = join(runtimeDirPath(options.homeDir), AGENT_CONFIG_FILE_NAME);
  let preference: AgentPreference = 'auto';
  try {
    if (await options.fs.exists(filePath)) {
      const parsed = AgentConfigFileSchema.safeParse(
        JSON.parse(await options.fs.readFile(filePath, 'utf8')),
      );
      if (parsed.success) {
        preference = parsed.data.preference;
      } else {
        options.logger.warn('ignoring invalid agent-config.json');
      }
    }
  } catch (error) {
    options.logger.warn('failed to load agent-config.json', { error });
  }

  const restrictAcl =
    options.restrictAcl ??
    (async (path: string): Promise<void> => {
      const acl = await applyOwnerOnlyAcl(path);
      if (!acl.ok) {
        options.logger.warn(
          'could not restrict file permissions; run the icacls command manually',
          {
            command: acl.command,
          },
        );
      }
    });

  let queue: Promise<void> = Promise.resolve();
  return {
    get: () => preference,
    set(next) {
      const content: AgentConfigFile = {
        preference: next,
        updatedAt: new Date(now()).toISOString(),
      };
      const write = async (): Promise<void> => {
        const path = await writePrivateFileAtomic(
          options.homeDir,
          AGENT_CONFIG_FILE_NAME,
          `${JSON.stringify(content, null, 2)}\n`,
          options.fs,
        );
        await restrictAcl(path);
        preference = next;
      };
      const result = queue.then(write);
      queue = result.catch(() => undefined);
      return result;
    },
  };
};

/** auto 면 우선순위 첫 가용 CLI, 명시 선택은 가용할 때만(자동 폴백 없음). */
export const selectActiveAgent = (
  preference: AgentPreference,
  agents: readonly DetectedAgent[],
): AgentAdapterId | null => {
  const isAvailable = (id: AgentAdapterId): boolean =>
    agents.some((agent) => agent.id === id && agent.available);
  if (preference !== 'auto') {
    return isAvailable(preference) ? preference : null;
  }
  return AGENT_PRIORITY.find(isAvailable) ?? null;
};
