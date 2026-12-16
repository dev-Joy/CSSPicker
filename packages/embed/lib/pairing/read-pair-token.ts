import { RUNTIME_MESSAGE_TYPES } from '../constants';

// spec §6.4.3-1·2 (D-23) — 데몬 `/pair` 페이지가 이미 제공하는 DOM(`#port` 텍스트·`input#token` value)에서
// 토큰을 읽는 순수 함수. 토큰은 반환값 외(콘솔·DOM·에러)로 쓰지 않는다.
// selector 형식은 packages/daemon/src/pair-page.ts:37,39 가 렌더하는 그대로다(데몬 수정 없음).

export type PairLocation = {
  readonly protocol: string;
  readonly hostname: string;
  readonly pathname: string;
  readonly port: string;
};

export type PairTokenMessage = {
  readonly type: typeof RUNTIME_MESSAGE_TYPES.PAIR_TOKEN;
  readonly port: number;
  readonly token: string;
};

/** 1..65535 정수 문자열만 허용(빈 문자열·소수·범위 초과는 null). */
const parsePort = (value: string): number | null => {
  if (!/^\d{1,5}$/.test(value)) {
    return null;
  }
  const port = Number(value);
  return port >= 1 && port <= 65_535 ? port : null;
};

export const readPairToken = (
  location: PairLocation,
  doc: {
    querySelector(selector: string): {
      readonly textContent: string | null;
      readonly value?: string;
    } | null;
  },
): PairTokenMessage | null => {
  if (
    location.protocol !== 'http:' ||
    location.hostname !== '127.0.0.1' ||
    location.pathname !== '/pair'
  ) {
    return null;
  }
  const port = parsePort(location.port);
  if (port === null) {
    return null;
  }
  // 페이지가 표기한 포트가 있으면 location.port 와 일치할 때만 신뢰한다(위조 페이지 방어 — E-32).
  const portText = doc.querySelector('#port')?.textContent?.trim() ?? '';
  if (portText !== '' && Number(portText) !== port) {
    return null;
  }
  const token = doc.querySelector('input#token')?.value;
  if (typeof token !== 'string' || token.length === 0) {
    return null;
  }
  return { type: RUNTIME_MESSAGE_TYPES.PAIR_TOKEN, port, token };
};
