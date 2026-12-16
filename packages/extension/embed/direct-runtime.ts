import { RUNTIME_MESSAGE_TYPES } from '../lib/constants';
import { isRecord } from '../lib/is-record';
import type { RuntimeSend } from '../lib/messages/runtime';
import type { EmbedDaemonClient } from './auth-client';

// INT-20261215-140847 FR-2 — chrome.runtime 대체 인메모리 메시징 어댑터.
// DAEMON_REQUEST 는 embed 클라이언트로, 기능 메시지는 content 기능 묶음으로 같은 페이지 안에서 라우팅한다.

export type FeatureMessageTarget = {
  handleMessage(message: unknown): boolean;
};

export type EmbedRuntime = RuntimeSend & {
  emitToPanel(message: unknown): void;
  subscribe(listener: (message: unknown) => void): () => void;
};

export type CreateEmbedRuntimeOptions = {
  readonly client: EmbedDaemonClient;
  readonly getFeatures: () => FeatureMessageTarget | null | undefined;
};

export const createEmbedRuntime = (options: CreateEmbedRuntimeOptions): EmbedRuntime => {
  const listeners = new Set<(message: unknown) => void>();

  return {
    sendMessage(message) {
      if (
        isRecord(message) &&
        message['type'] === RUNTIME_MESSAGE_TYPES.DAEMON_REQUEST
      ) {
        return options.client.handleDaemonRequest(message);
      }
      try {
        options.getFeatures()?.handleMessage(message);
      } catch {
        // 기능 핸들러 예외가 런타임 계약을 깨지 않는다.
      }
      return Promise.resolve(undefined);
    },
    emitToPanel(message) {
      for (const listener of [...listeners]) {
        try {
          listener(message);
        } catch {
          // 리스너 격리 — 한 구독자 실패가 다른 구독자 전달을 막지 않는다.
        }
      }
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
};
