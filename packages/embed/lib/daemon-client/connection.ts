import {
  DAEMON_HOST,
  GetChangesResponseSchema,
  GetPreviewsResponseSchema,
  HealthResponseSchema,
  PendingResponseSchema,
  WS_PATH,
  WS_PROTOCOL,
  WS_TOKEN_PROTOCOL_PREFIX,
  WsServerEventSchema,
  type PreviewSession,
  type WsServerEvent,
} from '@csspicker/shared';
import { computeBackoffDelay } from './backoff';
import { daemonFetch, type FetchLike } from './daemon-fetch';
import { loadPairing, savePairing, type Pairing, type StorageLike } from './pairing-store';
import { probeDaemon, type ProbeResult } from './probe';
import { computeSyncResolved, missingFromPending, type SyncResolved } from './resync';

// FR-07 — 장수명 WS 호스트(SidePanel/Offscreen 전용; Background Service Worker 사용 금지 §6.4.1).
// 단절 시 지수 백오프 재연결(§6.4.6), open 시 재동기화 → onSyncResolved('sync:resolved'),
// 업그레이드 실패 시 GET /health 로 401 여부를 확인해 pairing 'required' 로 전환한다.

// 핸들러 인자는 never: 브라우저 WebSocket(Event/MessageEvent/CloseEvent)과 테스트 더블을 모두 수용한다.
export type WsLike = {
  onopen: ((event: never) => void) | null;
  onclose: ((event: never) => void) | null;
  onerror: ((event: never) => void) | null;
  onmessage: ((event: never) => void) | null;
  close(code?: number, reason?: string): void;
};

export type WsFactory = (url: string, protocols: string[]) => WsLike;

export type TimersLike = {
  setTimeout(callback: () => void, ms: number): unknown;
  clearTimeout(handle: unknown): void;
};

export type WsConnectionState = 'connecting' | 'open' | 'closed';
export type PairingState = 'ok' | 'required';
export type DaemonConnectionState = {
  readonly ws: WsConnectionState;
  readonly pairing: PairingState;
};

export type DaemonConnectionOptions = {
  readonly wsFactory: WsFactory;
  readonly fetchFn: FetchLike;
  readonly storage: StorageLike;
  readonly timers: TimersLike;
  readonly getLocalUnresolvedIds: () => readonly string[] | Promise<readonly string[]>;
  readonly onEvent: (event: WsServerEvent) => void;
  readonly onSyncResolved: (resolved: SyncResolved) => void;
  readonly onPreviewsResync?: (previews: readonly PreviewSession[]) => void;
  readonly onPairingChange?: (pairing: PairingState) => void;
  readonly onStateChange?: (state: DaemonConnectionState) => void;
  readonly random?: () => number;
};

export type DaemonConnection = {
  /** 저장된 페어링을 읽어 연결을 시작(재호출 시 재시작 — 재페어링 후 사용). */
  start(): Promise<void>;
  stop(): void;
  state(): DaemonConnectionState;
};

export const wsUrl = (port: number): string => `ws://${DAEMON_HOST}:${port}${WS_PATH}`;

export const wsProtocols = (token: string): string[] => [
  WS_PROTOCOL,
  `${WS_TOKEN_PROTOCOL_PREFIX}${token}`,
];

const PENDING_RESYNC_PATH = '/changes/pending?includeClaimed=true&acceptKinds=text_change';

export const createDaemonConnection = (options: DaemonConnectionOptions): DaemonConnection => {
  let wsState: WsConnectionState = 'closed';
  let pairingState: PairingState = 'ok';
  let socket: WsLike | null = null;
  let pairing: Pairing | null = null;
  let attempt = 0;
  let timer: unknown = null;
  let generation = 0;

  const snapshot = (): DaemonConnectionState => ({ ws: wsState, pairing: pairingState });

  const setWs = (next: WsConnectionState): void => {
    if (wsState !== next) {
      wsState = next;
      options.onStateChange?.(snapshot());
    }
  };

  const setPairing = (next: PairingState): void => {
    if (pairingState !== next) {
      pairingState = next;
      options.onPairingChange?.(next);
      options.onStateChange?.(snapshot());
    }
  };

  const clearTimer = (): void => {
    if (timer !== null) {
      options.timers.clearTimeout(timer);
      timer = null;
    }
  };

  const detach = (): void => {
    if (socket !== null) {
      const current = socket;
      socket = null;
      current.onopen = null;
      current.onclose = null;
      current.onerror = null;
      current.onmessage = null;
      current.close();
    }
  };

  const resync = async (gen: number): Promise<void> => {
    const pending = await daemonFetch(
      PENDING_RESYNC_PATH,
      {},
      { pairing, fetchFn: options.fetchFn, schema: PendingResponseSchema },
    );
    if (gen !== generation) {
      return;
    }
    if (pending.kind === 'pairing-required') {
      setPairing('required');
      return;
    }
    if (pending.kind !== 'ok') {
      return; // 다음 재연결 시 재시도
    }
    const localIds = await options.getLocalUnresolvedIds();
    const missing = missingFromPending(localIds, pending.data);
    let byIds: Parameters<typeof computeSyncResolved>[2] = { changes: [] };
    if (missing.length > 0) {
      const query = missing.map((id) => encodeURIComponent(id)).join(',');
      const fetched = await daemonFetch(
        `/changes?ids=${query}`,
        {},
        { pairing, fetchFn: options.fetchFn, schema: GetChangesResponseSchema },
      );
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
      byIds = fetched.data;
    }
    const resolved = computeSyncResolved(localIds, pending.data, byIds);
    if (resolved.appliedIds.length + resolved.skipped.length + resolved.unknownIds.length > 0) {
      options.onSyncResolved(resolved);
    }
    if (options.onPreviewsResync !== undefined) {
      try {
        const previews = await daemonFetch(
          '/previews',
          {},
          { pairing, fetchFn: options.fetchFn, schema: GetPreviewsResponseSchema },
        );
        if (gen !== generation) {
          return;
        }
        if (previews.kind === 'ok') {
          options.onPreviewsResync(previews.data.previews);
        }
      } catch {
        // 프리뷰 재동기화 실패가 기존 큐 재동기화를 깨지 않는다.
      }
    }
  };

  /** 성공 포트를 chrome.storage.session(csspicker.pairing)에 저장하고 메모리 페어링도 갱신한다. */
  const adoptPort = async (port: number): Promise<void> => {
    if (pairing === null) {
      return;
    }
    const next: Pairing = { port, token: pairing.token };
    pairing = next;
    try {
      await savePairing(options.storage, next);
    } catch {
      // 저장 실패는 연결을 막지 않는다(다음 start() 가 다시 프로브한다).
    }
  };

  /** §6.4.6 포트 프로브: found → 저장·WS 연결, 401 → 재페어링, not-found → 백오프 후 재프로브. */
  const reprobe = async (gen: number): Promise<void> => {
    if (pairing === null) {
      return;
    }
    const result: ProbeResult = await probeDaemon({
      token: pairing.token,
      lastPort: pairing.port,
      fetchFn: options.fetchFn,
    });
    if (gen !== generation) {
      return;
    }
    if (result.kind === 'repair-required') {
      setPairing('required'); // 재페어링 후 start() 재호출까지 프로브·재연결하지 않는다.
      return;
    }
    if (result.kind === 'not-found') {
      scheduleReconnect(gen); // 즉시 무한 루프 금지 — 지수 백오프 후 다시 프로브
      return;
    }
    await adoptPort(result.port);
    if (gen !== generation) {
      return;
    }
    connect(gen, result.port);
  };

  const scheduleReconnect = (gen: number): void => {
    clearTimer();
    const delay = computeBackoffDelay(attempt, options.random);
    attempt += 1;
    timer = options.timers.setTimeout(() => {
      timer = null;
      if (gen === generation) {
        void reprobe(gen).catch(() => scheduleReconnect(gen));
      }
    }, delay);
  };

  /** 업그레이드 실패(브라우저는 상태 코드를 노출하지 않음) → GET /health 로 401 판별. */
  const probeAfterFailedUpgrade = async (gen: number): Promise<void> => {
    const health = await daemonFetch(
      '/health',
      {},
      { pairing, fetchFn: options.fetchFn, schema: HealthResponseSchema },
    );
    if (gen !== generation) {
      return;
    }
    if (health.kind === 'pairing-required') {
      setPairing('required'); // 재페어링 후 start() 재호출까지 재연결하지 않는다.
      return;
    }
    scheduleReconnect(gen);
  };

  const connect = (gen: number, port: number): void => {
    if (pairing === null) {
      return;
    }
    setWs('connecting');
    let opened = false;
    const ws = options.wsFactory(wsUrl(port), wsProtocols(pairing.token));
    socket = ws;
    ws.onopen = () => {
      if (socket !== ws || gen !== generation) {
        return;
      }
      opened = true;
      attempt = 0;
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
      if (opened) {
        scheduleReconnect(gen);
      } else {
        void probeAfterFailedUpgrade(gen).catch(() => scheduleReconnect(gen));
      }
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
      try {
        pairing = await loadPairing(options.storage);
      } catch {
        // 저장소 접근 실패(권한 누락 등) — 거짓 'ok' 대신 재페어링 필요로 노출한다.
        pairing = null;
      }
      if (gen !== generation) {
        return;
      }
      if (pairing === null) {
        setPairing('required');
        return;
      }
      await reprobe(gen);
    },
    stop,
    state: snapshot,
  };
};
