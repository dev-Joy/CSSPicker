import {
  GetChangesResponseSchema,
  GetPreviewsResponseSchema,
  PendingResponseSchema,
  WsServerEventSchema,
  type PreviewSession,
  type WsServerEvent,
} from '@csspicker/shared';
import { computeBackoffDelay } from '../lib/daemon-client/backoff';
import type { TimersLike, WsLike } from '../lib/daemon-client/connection';
import {
  computeSyncResolved,
  missingFromPending,
  type SyncResolved,
} from '../lib/daemon-client/resync';
import type { EmbedDaemonClient } from './auth-client';

// INT-20261215-140847 FR-2·E-4 — embed 장수명 WS 연결 호스트.
// chrome.storage 페어링·포트 프로브 없이 embed 클라이언트로 재동기화·백오프 재연결을 수행한다.

export type EmbedConnectionState = 'connecting' | 'open' | 'closed';
export type EmbedPairingState = 'ok' | 'required';

export type EmbedConnectionSnapshot = {
  readonly ws: EmbedConnectionState;
  readonly pairing: EmbedPairingState;
};

export type CreateEmbedConnectionOptions = {
  readonly client: EmbedDaemonClient;
  readonly wsFactory: (url: string, protocols: string[]) => WsLike;
  readonly timers: TimersLike;
  readonly random?: () => number;
  readonly getLocalUnresolvedIds: () => readonly string[];
  readonly onEvent: (event: WsServerEvent) => void;
  readonly onSyncResolved: (resolved: SyncResolved) => void;
  readonly onPreviewsResync?: (previews: readonly PreviewSession[]) => void;
  readonly onStateChange: (state: EmbedConnectionSnapshot) => void;
  /** 데몬 도달 가능 여부 변화(open → true, open 전 실패 → false). 동일값은 중복 통지하지 않는다. */
  readonly onReachabilityChange?: (reachable: boolean) => void;
};

export type EmbedConnection = {
  start(): Promise<void>;
  stop(): void;
  state(): EmbedConnectionSnapshot;
};

const PENDING_RESYNC_PATH = '/changes/pending?includeClaimed=true&acceptKinds=text_change';

export const createEmbedConnection = (options: CreateEmbedConnectionOptions): EmbedConnection => {
  let wsState: EmbedConnectionState = 'closed';
  let pairingState: EmbedPairingState = 'ok';
  let socket: WsLike | null = null;
  let attempt = 0;
  let timer: unknown = null;
  let generation = 0;
  let reachable: boolean | null = null;

  const snapshot = (): EmbedConnectionSnapshot => ({ ws: wsState, pairing: pairingState });

  const setWs = (next: EmbedConnectionState): void => {
    if (wsState !== next) {
      wsState = next;
      options.onStateChange(snapshot());
    }
  };

  const setPairing = (next: EmbedPairingState): void => {
    if (pairingState !== next) {
      pairingState = next;
      options.onStateChange(snapshot());
    }
  };

  const setReachable = (next: boolean): void => {
    if (reachable === next) {
      return;
    }
    reachable = next;
    try {
      options.onReachabilityChange?.(next);
    } catch {
      // 통지 콜백 예외는 연결 루프로 전파하지 않는다.
    }
  };

  const clearTimer = (): void => {
    if (timer !== null) {
      options.timers.clearTimeout(timer);
      timer = null;
    }
  };

  const detach = (): void => {
    if (socket === null) {
      return;
    }
    const current = socket;
    socket = null;
    current.onopen = null;
    current.onclose = null;
    current.onerror = null;
    current.onmessage = null;
    current.close();
  };

  const resync = async (gen: number): Promise<void> => {
    const pending = await options.client.requestJson(PENDING_RESYNC_PATH);
    if (gen !== generation) {
      return;
    }
    if (pending.kind === 'pairing-required') {
      setPairing('required');
      return;
    }
    if (pending.kind !== 'ok') {
      return;
    }
    const parsedPending = PendingResponseSchema.safeParse(pending.data);
    if (!parsedPending.success) {
      return;
    }
    const localIds = options.getLocalUnresolvedIds();
    const missing = missingFromPending(localIds, parsedPending.data);
    let byIds: Parameters<typeof computeSyncResolved>[2] = null;
    if (missing.length > 0) {
      const query = missing.map((id) => encodeURIComponent(id)).join(',');
      const fetched = await options.client.requestJson(`/changes?ids=${query}`);
      if (gen !== generation) {
        return;
      }
      if (fetched.kind === 'pairing-required') {
        setPairing('required');
        return;
      }
      if (fetched.kind !== 'ok') {
        return;
      }
      const parsedChanges = GetChangesResponseSchema.safeParse(fetched.data);
      if (!parsedChanges.success) {
        return;
      }
      byIds = parsedChanges.data;
    }
    const resolved = computeSyncResolved(localIds, parsedPending.data, byIds);
    if (resolved.appliedIds.length + resolved.skipped.length + resolved.unknownIds.length > 0) {
      options.onSyncResolved(resolved);
    }
    if (options.onPreviewsResync !== undefined) {
      try {
        const previews = await options.client.requestJson('/previews');
        if (gen !== generation) {
          return;
        }
        if (previews.kind === 'ok') {
          const parsedPreviews = GetPreviewsResponseSchema.safeParse(previews.data);
          if (parsedPreviews.success) {
            options.onPreviewsResync(parsedPreviews.data.previews);
          }
        }
      } catch {
        // 프리뷰 재동기화 실패가 기존 큐 재동기화를 깨지 않는다.
      }
    }
  };

  const scheduleReconnect = (gen: number): void => {
    if (gen !== generation) {
      return;
    }
    clearTimer();
    const delay = computeBackoffDelay(attempt, options.random);
    attempt += 1;
    timer = options.timers.setTimeout(() => {
      timer = null;
      if (gen === generation) {
        void connect(gen);
      }
    }, delay);
  };

  const connect = async (gen: number): Promise<void> => {
    if (gen !== generation) {
      return;
    }
    setWs('connecting');
    let info: { readonly url: string; readonly protocols: string[] };
    try {
      info = await options.client.wsConnectInfo();
    } catch {
      if (gen === generation) {
        setReachable(false);
        scheduleReconnect(gen);
      }
      return;
    }
    if (gen !== generation) {
      return;
    }
    let ws: WsLike;
    try {
      ws = options.wsFactory(info.url, info.protocols);
    } catch {
      if (gen === generation) {
        setReachable(false);
        scheduleReconnect(gen);
      }
      return;
    }
    socket = ws;
    let opened = false;
    ws.onopen = () => {
      if (socket !== ws || gen !== generation) {
        return;
      }
      opened = true;
      attempt = 0;
      setReachable(true);
      setPairing('ok');
      setWs('open');
      void resync(gen).catch(() => undefined);
    };
    ws.onmessage = (event: { data: unknown }) => {
      if (socket !== ws || typeof event.data !== 'string') {
        return;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(event.data);
      } catch {
        return;
      }
      const parsed = WsServerEventSchema.safeParse(raw);
      if (parsed.success) {
        options.onEvent(parsed.data);
      }
    };
    ws.onerror = () => undefined; // onclose 가 뒤따른다.
    ws.onclose = () => {
      if (socket !== ws) {
        return;
      }
      socket = null;
      setWs('closed');
      if (gen !== generation) {
        return;
      }
      if (!opened) {
        setPairing('ok');
        setReachable(false);
      }
      // bootstrap 모드 토큰 1회 갱신(proxy 모드는 no-op true). 실패해도 백오프 재연결은 계속한다.
      void Promise.resolve(options.client.refreshBootstrapToken()).catch(() => false);
      scheduleReconnect(gen);
    };
  };

  const stop = (): void => {
    generation += 1;
    clearTimer();
    detach();
    setWs('closed');
  };

  return {
    async start() {
      stop();
      const gen = generation;
      attempt = 0;
      await connect(gen);
    },
    stop,
    state: snapshot,
  };
};
