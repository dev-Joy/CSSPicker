import { randomBytes } from 'node:crypto';
import {
  BOOTSTRAP_TOKEN_TTL_MS,
  normalizeOriginKey,
  type BootstrapTokenResponse,
} from '@csspicker/shared';
import { tokensEqual } from './token.js';

// spec §6.1.15 · §6.4.3 — 인메모리 단기·Origin 귀속 부트스트랩 토큰(마스터 토큰 미노출)
export type BootstrapTokenStore = {
  issue(origin: string): BootstrapTokenResponse;
  verify(token: string | undefined, origin: string): boolean;
  sweep(): void;
  size(): number;
};

export type BootstrapTokenStoreOptions = {
  readonly now?: () => number;
  readonly ttlMs?: number;
  readonly randomToken?: () => string;
  readonly maxEntries?: number;
};

type Entry = {
  readonly token: string;
  readonly originKey: string;
  readonly expiresAt: number;
};

const DEFAULT_MAX_ENTRIES = 256;
const BOOTSTRAP_TOKEN_BYTES = 24;

const generateBootstrapToken = (): string => randomBytes(BOOTSTRAP_TOKEN_BYTES).toString('hex');

export const createBootstrapTokenStore = (
  options: BootstrapTokenStoreOptions = {},
): BootstrapTokenStore => {
  const now = options.now ?? Date.now;
  const ttlMs = options.ttlMs ?? BOOTSTRAP_TOKEN_TTL_MS;
  const randomToken = options.randomToken ?? generateBootstrapToken;
  const maxEntries = options.maxEntries ?? DEFAULT_MAX_ENTRIES;
  const entries = new Map<string, Entry>();

  const prune = (currentTime: number): void => {
    for (const [key, entry] of entries) {
      if (entry.expiresAt <= currentTime) {
        entries.delete(key);
      }
    }
  };

  return {
    issue(origin) {
      const originKey = normalizeOriginKey(origin);
      if (originKey === null) {
        throw new TypeError('bootstrap token origin must be an http(s) URL');
      }
      const currentTime = now();
      prune(currentTime);
      while (entries.size >= maxEntries) {
        const oldest = entries.keys().next();
        if (oldest.done === true) {
          break;
        }
        entries.delete(oldest.value);
      }
      const token = randomToken();
      const expiresAt = currentTime + ttlMs;
      entries.set(token, { token, originKey, expiresAt });
      return { token, originKey, expiresAt: new Date(expiresAt).toISOString() };
    },
    verify(token, origin) {
      const originKey = normalizeOriginKey(origin);
      if (originKey === null) {
        return false;
      }
      prune(now());
      for (const entry of entries.values()) {
        if (!tokensEqual(entry.token, token)) {
          continue;
        }
        return entry.originKey === originKey;
      }
      return false;
    },
    sweep() {
      prune(now());
    },
    size() {
      return entries.size;
    },
  };
};
