import { PAIRING_STORAGE_KEY } from '../constants';

// FR-07 — 1회 페어링(토큰·포트)을 chrome.storage.session 에 저장. StorageLike 로 주입해 테스트한다.
// 토큰은 저장소 외(로그·콘솔·에러 메시지)로 내보내지 않는다(AGENTS.md §4-6).

export type StorageLike = {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  remove(key: string): Promise<void>;
};

export type Pairing = { readonly port: number; readonly token: string };

export const isPairing = (value: unknown): value is Pairing => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { port, token } = value as { port?: unknown; token?: unknown };
  return (
    typeof port === 'number' &&
    Number.isInteger(port) &&
    port >= 1 &&
    port <= 65_535 &&
    typeof token === 'string' &&
    token.length > 0
  );
};

export const loadPairing = async (storage: StorageLike): Promise<Pairing | null> => {
  const items = await storage.get(PAIRING_STORAGE_KEY);
  const value = items[PAIRING_STORAGE_KEY];
  return isPairing(value) ? { port: value.port, token: value.token } : null;
};

export const savePairing = async (storage: StorageLike, pairing: Pairing): Promise<void> => {
  if (!isPairing(pairing)) {
    throw new TypeError('invalid pairing: port must be 1..65535 and token non-empty');
  }
  await storage.set({ [PAIRING_STORAGE_KEY]: { port: pairing.port, token: pairing.token } });
};

export const clearPairing = async (storage: StorageLike): Promise<void> => {
  await storage.remove(PAIRING_STORAGE_KEY);
};
