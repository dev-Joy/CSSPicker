// ISOLATED(content) 수신 디스패처. 핸들러 맵을 주입식으로 등록해 이후 배치(preview·hover·3D)가
// 같은 리스너에 타입만 추가할 수 있게 한다.

export type ContentMessageHandler = (payload: unknown) => void;

export type ContentRouter = {
  register(type: string, handler: ContentMessageHandler): () => void;
  /** `{ type, payload }` 형식을 검사해 등록 핸들러로 전달. 처리했으면 true. */
  dispatch(message: unknown): boolean;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

export const createContentRouter = (
  handlers: Readonly<Record<string, ContentMessageHandler>> = {},
): ContentRouter => {
  const registry = new Map<string, ContentMessageHandler>(Object.entries(handlers));

  return {
    register(type, handler) {
      registry.set(type, handler);
      return () => {
        if (registry.get(type) === handler) {
          registry.delete(type);
        }
      };
    },
    dispatch(message) {
      if (!isRecord(message) || typeof message['type'] !== 'string') {
        return false;
      }
      const handler = registry.get(message['type']);
      if (handler === undefined) {
        return false;
      }
      try {
        handler(message['payload']);
      } catch {
        // 핸들러 격리 — 한 기능의 실패가 다른 메시지 처리를 막지 않는다.
      }
      return true;
    },
  };
};
