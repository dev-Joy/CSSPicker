import {
  DEFAULT_PORT,
  HealthResponseSchema,
  PORT_RANGE_END,
  TOKEN_HEADER,
  UnauthorizedErrorSchema,
} from '@csspicker/shared';
import { daemonUrl, type FetchLike } from './daemon-fetch';

// spec §6.4.6 — Extension 포트 프로브. 마지막 성공 포트 → 19520~19529 순서로 /health 1회씩 확인한다.
// 토큰은 X-CSSPicker-Token 헤더로만 보내며, service 식별자 확인 전에는 WS 연결을 시도하지 않는다.

export type ProbeResult =
  | { readonly kind: 'found'; readonly port: number }
  | { readonly kind: 'repair-required'; readonly port: number }
  | { readonly kind: 'not-found' };

export type ProbeOptions = {
  readonly token: string;
  readonly lastPort?: number;
  readonly fetchFn: FetchLike;
};

/** [초안] 포트당 /health 1회 — hung 연결이 전체 프로브를 막지 않도록 짧게 끊는다. */
export const PROBE_TIMEOUT_MS = 2_000;

/** 마지막 성공 포트(유효할 때) → 19520~19529(중복 제외) 순서. */
export const probePorts = (lastPort?: number): number[] => {
  const ports: number[] = [];
  if (lastPort !== undefined && Number.isInteger(lastPort) && lastPort >= 1 && lastPort <= 65_535) {
    ports.push(lastPort);
  }
  for (let port = DEFAULT_PORT; port <= PORT_RANGE_END; port += 1) {
    if (!ports.includes(port)) {
      ports.push(port);
    }
  }
  return ports;
};

const probePort = async (port: number, options: ProbeOptions): Promise<ProbeResult | null> => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await options.fetchFn(daemonUrl(port, '/health'), {
      method: 'GET',
      headers: { [TOKEN_HEADER]: options.token },
      cache: 'no-store',
      signal: controller.signal,
    });
    if (response.status === 401) {
      // spec §6.4.6 — 본문 `repairRequired: true` 인 데몬의 401 만 재페어링으로 판정한다.
      // 본문 파싱 실패·필드 부재·false 는 다른 서비스로 보고 다음 포트로 넘어간다.
      try {
        return UnauthorizedErrorSchema.safeParse(await response.json()).success
          ? { kind: 'repair-required', port }
          : null;
      } catch {
        return null;
      }
    }
    if (!response.ok) {
      return null;
    }
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      return null;
    }
    // 200 이어도 service/스키마가 다르면 다른 서비스로 보고 다음 포트로 넘어간다.
    return HealthResponseSchema.safeParse(body).success ? { kind: 'found', port } : null;
  } catch {
    return null; // 연결 실패·타임아웃 → 다음 포트
  } finally {
    clearTimeout(timeout);
  }
};

export const probeDaemon = async (options: ProbeOptions): Promise<ProbeResult> => {
  for (const port of probePorts(options.lastPort)) {
    const result = await probePort(port, options);
    if (result !== null) {
      return result;
    }
  }
  return { kind: 'not-found' };
};
