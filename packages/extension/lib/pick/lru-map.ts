export const DEFAULT_PICK_LRU_LIMIT = 20;

export type LruMap<K, V> = {
  get(key: K): V | undefined;
  set(key: K, value: V): void;
  has(key: K): boolean;
  delete(key: K): boolean;
  clear(): void;
  readonly size: number;
};

/**
 * 삽입·조회 시 최근 사용(MRU)으로 갱신하고, 상한 초과 시 가장 오래된 항목을 축출하는 LRU 맵.
 */
export const createLruMap = <K, V>(maxSize = DEFAULT_PICK_LRU_LIMIT): LruMap<K, V> => {
  const limit =
    Number.isFinite(maxSize) && maxSize >= 1 ? Math.trunc(maxSize) : DEFAULT_PICK_LRU_LIMIT;
  const entries = new Map<K, V>();

  return {
    get(key) {
      if (!entries.has(key)) {
        return undefined;
      }
      const value = entries.get(key) as V;
      entries.delete(key);
      entries.set(key, value);
      return value;
    },
    set(key, value) {
      if (entries.has(key)) {
        entries.delete(key);
      }
      entries.set(key, value);
      while (entries.size > limit) {
        const oldest = entries.keys().next();
        if (oldest.done) {
          break;
        }
        entries.delete(oldest.value);
      }
    },
    has(key) {
      return entries.has(key);
    },
    delete(key) {
      return entries.delete(key);
    },
    clear() {
      entries.clear();
    },
    get size() {
      return entries.size;
    },
  };
};
