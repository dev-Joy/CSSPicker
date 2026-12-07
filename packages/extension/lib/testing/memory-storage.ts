import type { StorageLike } from '../daemon-client/pairing-store';

// 테스트 전용 chrome.storage.session 대역. entrypoints 에서 import 금지.
export const createMemoryStorage = (initial: Record<string, unknown> = {}) => {
  const data = new Map(Object.entries(initial));
  const storage: StorageLike = {
    get: async (key) => (data.has(key) ? { [key]: data.get(key) } : {}),
    set: async (items) => {
      for (const [key, value] of Object.entries(items)) {
        data.set(key, value);
      }
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
  return { storage, data };
};
