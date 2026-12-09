import type { Capture3DSnapshotPayload, Snapshot3DResultPayload } from '../messages/types';
import { parseSnapshot3DResult } from '../messages/schemas';
import { CLONE_LIMITS, type Layer3DCloneBundle } from './dom-clone-types';
import { parseAndSanitizeCloneBundle } from './dom-sanitizer';
import { isRecord } from '../is-record';

// INT-20261206-005146 FR-07·D-11 — 확장 페이지 ↔ content script 직접 통신 래퍼.
// SW 3중 직렬화·메모리 피크를 우회하며, 1MB 초과 시 단회성 Port 청킹으로 수신한다.

export const DIRECT_CLONE_MESSAGE_TYPE = 'DIRECT_CAPTURE_3D_CLONE' as const;
export const DIRECT_CLONE_PORT_NAME = 'csspicker-3d-clone' as const;
export const DIRECT_CLONE_PORT_THRESHOLD_BYTES = 1_048_576 as const;
export const DIRECT_CLONE_CHUNK_SIZE = 262_144 as const;

/**
 * INT-20261206-005147 §6.4 — 별도 3D 창 ↔ 대상 탭 top frame 수명 감지 전용 Port 이름 접두사.
 * 스냅샷은 기존 requestDirect3DSnapshot 를 재사용하며 이 Port 는 무효화 통지만 담당한다.
 */
export const LAYER3D_WINDOW_PORT_PREFIX = 'csspicker-layer3d:' as const;
/** content → 별도 창 — 페이지 이탈·파괴로 대상이 무효화됨. */
export const PORT_TARGET_INVALIDATED = 'PORT_TARGET_INVALIDATED' as const;

const POSITIVE_INT_PATTERN = /^[1-9]\d*$/;

/** 10진 양의 정수 문자열(선행 0·부호·소수 불허)이면 안전 정수, 아니면 null. */
export const parsePositiveIntString = (raw: string): number | null => {
  if (!POSITIVE_INT_PATTERN.test(raw)) {
    return null;
  }
  const parsed = Number(raw);
  return Number.isSafeInteger(parsed) ? parsed : null;
};

/** `csspicker-layer3d:<tabId>` 형식이면 양의 정수 tabId, 아니면 null. */
export const parseLayer3DWindowPortName = (name: string): number | null =>
  name.startsWith(LAYER3D_WINDOW_PORT_PREFIX)
    ? parsePositiveIntString(name.slice(LAYER3D_WINDOW_PORT_PREFIX.length))
    : null;

export const layer3DWindowPortNameOf = (tabId: number): string =>
  `${LAYER3D_WINDOW_PORT_PREFIX}${tabId}`;

const MAX_PORT_CHUNKS = 64;
const MAX_PORT_ASSEMBLED_BYTES = CLONE_LIMITS.MAX_BUNDLE_BYTES * 2;
const PORT_RECEIVE_TIMEOUT_MS = 10_000;

export type DirectCaptureRequest = {
  readonly type: typeof DIRECT_CLONE_MESSAGE_TYPE;
  readonly payload: Capture3DSnapshotPayload;
};

export type DirectCaptureResponse =
  | {
      readonly kind: 'ok';
      readonly result: Snapshot3DResultPayload;
    }
  | {
      readonly kind: 'use-port';
      readonly requestId: string;
      readonly byteLength: number;
    }
  | {
      readonly kind: 'error';
      readonly reason?: string;
    };

export type DirectPortFetchMessage = {
  readonly kind: 'fetch';
  readonly requestId: string;
};

export type PortLike = {
  readonly name: string;
  postMessage(message: unknown): void;
  disconnect(): void;
  readonly onMessage: {
    addListener(listener: (message: unknown) => void): void;
    removeListener(listener: (message: unknown) => void): void;
  };
  readonly onDisconnect: {
    addListener(listener: () => void): void;
    removeListener(listener: () => void): void;
  };
};

export type DirectTabsTransport = {
  sendMessage(
    tabId: number,
    message: unknown,
    options?: { readonly frameId?: number },
  ): Promise<unknown> | unknown;
  connect?(
    tabId: number,
    connectInfo: { readonly name: string; readonly frameId?: number },
  ): PortLike;
};

/** 복제 번들이 폴백 없이 유효한 평면 DOM을 1개 이상 포함하는지 판정한다. */
export const hasUsableCloneBundle = (
  bundle: Layer3DCloneBundle | null | undefined,
): bundle is Layer3DCloneBundle =>
  bundle !== undefined &&
  bundle !== null &&
  bundle.fallbackReason === undefined &&
  bundle.planes.some((plane) => plane.root !== undefined);

const sanitizeResultPayload = (
  raw: unknown,
  expectedOrigin?: string,
): Snapshot3DResultPayload | null => {
  const parsed = parseSnapshot3DResult(raw, expectedOrigin);
  if (!parsed.ok) {
    return null;
  }
  const value = parsed.value;
  if (value.cloneBundle === undefined) {
    return value;
  }
  const sanitizedBundle = parseAndSanitizeCloneBundle(value.cloneBundle, expectedOrigin);
  if (sanitizedBundle === null) {
    const { cloneBundle: _removed, ...rest } = value;
    return rest;
  }
  return { ...value, cloneBundle: sanitizedBundle };
};

const receiveViaPort = (
  tabs: DirectTabsTransport,
  tabId: number,
  requestId: string,
  expectedOrigin?: string,
): Promise<Snapshot3DResultPayload | null> => {
  if (typeof tabs.connect !== 'function') {
    return Promise.resolve(null);
  }
  let port: PortLike;
  try {
    port = tabs.connect(tabId, { name: DIRECT_CLONE_PORT_NAME, frameId: 0 });
  } catch {
    return Promise.resolve(null);
  }

  return new Promise((resolve) => {
    let settled = false;
    let expectedTotal: number | null = null;
    let receivedCount = 0;
    let totalChars = 0;
    const chunks: Array<string | undefined> = [];

    const timers = globalThis as unknown as {
      setTimeout(callback: () => void, ms: number): unknown;
      clearTimeout(handle: unknown): void;
    };

    const finish = (result: Snapshot3DResultPayload | null): void => {
      if (settled) {
        return;
      }
      settled = true;
      timers.clearTimeout(timeoutHandle);
      try {
        port.onMessage.removeListener(onMessage);
        port.onDisconnect.removeListener(onDisconnect);
      } catch {
        // 포트 이미 종료됨
      }
      try {
        port.disconnect();
      } catch {
        // 무시
      }
      resolve(result);
    };

    const onDisconnect = (): void => {
      finish(null);
    };

    const onMessage = (message: unknown): void => {
      if (settled || !isRecord(message) || message['requestId'] !== requestId) {
        return;
      }
      if (message['kind'] === 'error') {
        finish(null);
        return;
      }
      if (message['kind'] !== 'chunk') {
        return;
      }
      const index = message['index'];
      const total = message['total'];
      const data = message['data'];
      if (
        typeof index !== 'number' ||
        typeof total !== 'number' ||
        typeof data !== 'string' ||
        !Number.isInteger(index) ||
        !Number.isInteger(total) ||
        total < 1 ||
        total > MAX_PORT_CHUNKS ||
        index < 0 ||
        index >= total
      ) {
        finish(null);
        return;
      }
      if (expectedTotal === null) {
        expectedTotal = total;
      } else if (expectedTotal !== total) {
        finish(null);
        return;
      }
      if (chunks[index] !== undefined) {
        return;
      }
      totalChars += data.length;
      if (totalChars > MAX_PORT_ASSEMBLED_BYTES) {
        finish(null);
        return;
      }
      chunks[index] = data;
      receivedCount += 1;

      if (receivedCount === expectedTotal) {
        const joined = chunks.join('');
        try {
          const parsedJson: unknown = JSON.parse(joined);
          finish(sanitizeResultPayload(parsedJson, expectedOrigin));
        } catch {
          finish(null);
        }
      }
    };

    const timeoutHandle = timers.setTimeout(() => {
      finish(null);
    }, PORT_RECEIVE_TIMEOUT_MS);

    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);

    try {
      const fetchMsg: DirectPortFetchMessage = { kind: 'fetch', requestId };
      port.postMessage(fetchMsg);
    } catch {
      finish(null);
    }
  });
};

/**
 * 확장 페이지에서 대상 탭 top frame(frameId: 0) content script로 3D 복제 스냅샷을 직접 요청한다.
 * 1MB 초과 응답은 Port 청킹으로 조립·정제하며, 실패·미지원 시 null을 반환해 SW 폴백을 허용한다.
 */
export const requestDirect3DSnapshot = async (
  tabs: DirectTabsTransport,
  tabId: number,
  request: Capture3DSnapshotPayload,
  expectedOrigin?: string,
): Promise<Snapshot3DResultPayload | null> => {
  try {
    const message: DirectCaptureRequest = {
      type: DIRECT_CLONE_MESSAGE_TYPE,
      payload: request,
    };
    const response = await Promise.resolve(tabs.sendMessage(tabId, message, { frameId: 0 }));
    if (!isRecord(response)) {
      return null;
    }
    if (response['kind'] === 'ok') {
      return sanitizeResultPayload(response['result'], expectedOrigin);
    }
    if (response['kind'] === 'use-port') {
      const requestId = response['requestId'];
      const byteLength = response['byteLength'];
      if (
        typeof requestId !== 'string' ||
        requestId.length === 0 ||
        typeof byteLength !== 'number' ||
        !Number.isFinite(byteLength) ||
        byteLength <= 0 ||
        byteLength > MAX_PORT_ASSEMBLED_BYTES
      ) {
        return null;
      }
      return await receiveViaPort(tabs, tabId, requestId, expectedOrigin);
    }
    return null;
  } catch {
    return null;
  }
};
