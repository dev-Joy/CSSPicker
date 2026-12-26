import { join } from 'node:path';
import { z } from 'zod';
import { LLM_CONFIG_FILE_NAME, LLM_PROVIDER_IDS, type LlmProviderId } from '@csspicker/shared';
import { applyOwnerOnlyAcl } from '../file-permissions.js';
import type { FsDeps } from '../fs-deps.js';
import type { Logger } from '../logger.js';
import { runtimeDirPath, writePrivateFileAtomic } from '../runtime-file.js';

// INT-20261224-123630 FR-5 · NFR-2 — 회사별 API 키와 활성 회사(~/.csspicker/llm-config.json, 0600).
// 파일 스키마는 키를 담으므로 shared 로 내보내지 않는다.

/** HTTP 헤더 값으로 안전한 ASCII 만 허용한다. 짧은 값은 로그 마스킹이 일반 문구를 훼손하므로 거부한다. */
const API_KEY_PATTERN = /^[\x21\x23-\x26\x28-\x5b\x5d-\x7e]{16,512}$/;

export const isValidApiKey = (value: string): boolean => API_KEY_PATTERN.test(value);

const ProviderEntrySchema = z
  .object({ apiKey: z.string().regex(API_KEY_PATTERN), consentedAt: z.string() })
  .strict();

const LlmConfigFileSchema = z
  .object({
    activeProvider: z.enum(LLM_PROVIDER_IDS).nullable(),
    providers: z.partialRecord(z.enum(LLM_PROVIDER_IDS), ProviderEntrySchema),
  })
  .strict();

type LlmConfigFile = z.infer<typeof LlmConfigFileSchema>;

export type LlmActiveConfig = { readonly provider: LlmProviderId; readonly apiKey: string };

export type LlmConfigStatus = {
  readonly activeProvider: LlmProviderId | null;
  readonly registered: readonly LlmProviderId[];
  readonly corrupted: boolean;
};

export type LlmConfigStore = {
  /** 매번 파일을 다시 읽는다(재기동 없이 반영). 미설정·손상·활성 회사 없음이면 null. */
  readActive(): Promise<LlmActiveConfig | null>;
  status(): Promise<LlmConfigStatus>;
  /** 키를 저장하고 활성 회사로 만든다. 다른 회사의 키는 유지한다. */
  setKey(provider: LlmProviderId, apiKey: string): Promise<void>;
  /** 키가 등록되지 않은 회사면 저장 없이 false. */
  use(provider: LlmProviderId): Promise<boolean>;
  /** 회사를 생략하면 전부 지운다. 활성 회사를 지워도 다른 회사로 전환하지 않는다. */
  clear(provider?: LlmProviderId): Promise<void>;
  /** 지금까지 읽거나 저장한 모든 키(삭제한 키 포함, 마스킹용). */
  knownSecrets(): readonly string[];
};

export type LlmConfigStoreOptions = {
  readonly homeDir: string;
  readonly fs: FsDeps;
  readonly logger: Logger;
  readonly now?: () => number;
  /** Windows 소유자 전용 ACL 적용(기본 applyOwnerOnlyAcl). */
  readonly restrictAcl?: (path: string) => Promise<void> | void;
};

const EMPTY: LlmConfigFile = { activeProvider: null, providers: {} };

export const createLlmConfigStore = (options: LlmConfigStoreOptions): LlmConfigStore => {
  const now = options.now ?? Date.now;
  const filePath = join(runtimeDirPath(options.homeDir), LLM_CONFIG_FILE_NAME);
  const secrets = new Set<string>();

  const remember = (apiKey: string): void => {
    secrets.add(apiKey);
    options.logger.addSecret(apiKey);
  };

  const restrictAcl =
    options.restrictAcl ??
    (async (path: string): Promise<void> => {
      const acl = await applyOwnerOnlyAcl(path);
      if (!acl.ok) {
        options.logger.warn(
          'could not restrict file permissions; run the icacls command manually',
          { command: acl.command },
        );
      }
    });

  const read = async (): Promise<{ config: LlmConfigFile; corrupted: boolean }> => {
    try {
      if (!(await options.fs.exists(filePath))) {
        return { config: EMPTY, corrupted: false };
      }
      const parsed = LlmConfigFileSchema.safeParse(
        JSON.parse(await options.fs.readFile(filePath, 'utf8')),
      );
      if (parsed.success) {
        for (const entry of Object.values(parsed.data.providers)) {
          remember(entry.apiKey);
        }
        return { config: parsed.data, corrupted: false };
      }
    } catch {
      // JSON.parse 오류 문구에는 파일 내용(키) 일부가 들어가므로 예외를 로그에 넘기지 않는다.
    }
    options.logger.warn('ignoring unreadable or invalid llm-config.json');
    return { config: EMPTY, corrupted: true };
  };

  const write = async (config: LlmConfigFile): Promise<void> => {
    const path = await writePrivateFileAtomic(
      options.homeDir,
      LLM_CONFIG_FILE_NAME,
      `${JSON.stringify(config, null, 2)}\n`,
      options.fs,
    );
    await restrictAcl(path);
  };

  const activeOf = (config: LlmConfigFile): LlmActiveConfig | null => {
    const provider = config.activeProvider;
    const entry = provider === null ? undefined : config.providers[provider];
    return provider === null || entry === undefined ? null : { provider, apiKey: entry.apiKey };
  };

  return {
    readActive: async () => activeOf((await read()).config),
    async status() {
      const { config, corrupted } = await read();
      return {
        activeProvider: activeOf(config)?.provider ?? null,
        registered: LLM_PROVIDER_IDS.filter((id) => config.providers[id] !== undefined),
        corrupted,
      };
    },
    async setKey(provider, apiKey) {
      if (!isValidApiKey(apiKey)) {
        throw new Error('invalid API key format');
      }
      remember(apiKey);
      const { config } = await read();
      await write({
        activeProvider: provider,
        providers: {
          ...config.providers,
          [provider]: { apiKey, consentedAt: new Date(now()).toISOString() },
        },
      });
    },
    async use(provider) {
      const { config } = await read();
      if (config.providers[provider] === undefined) {
        return false;
      }
      await write({ ...config, activeProvider: provider });
      return true;
    },
    async clear(provider) {
      if (provider === undefined) {
        await write(EMPTY);
        return;
      }
      const { config } = await read();
      const providers = { ...config.providers };
      delete providers[provider];
      await write({
        activeProvider: config.activeProvider === provider ? null : config.activeProvider,
        providers,
      });
    },
    knownSecrets: () => [...secrets],
  };
};
