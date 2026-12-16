import {
  EMBED_PROXY_PREFIX,
  EMBED_SCRIPT_PATH,
  WS_PATH,
  isLoopbackHost,
} from '@csspicker/shared';

// INT-20261215-140847 §6.3 — script src 경로로 embed 인증 모드·API/WS 베이스를 자동 결정한다.

export const EmbedAuthMode = {
  PROXY: 'proxy',
  BOOTSTRAP: 'bootstrap',
} as const;
export type EmbedAuthMode = (typeof EmbedAuthMode)[keyof typeof EmbedAuthMode];

export type EmbedDock = 'floating' | 'right' | 'bottom';

export interface InspectorEmbedConfig {
  readonly authMode: EmbedAuthMode;
  readonly apiBase: string;
  readonly wsUrl: string;
  readonly defaultDock?: EmbedDock;
}

export type EmbedLocationLike = {
  readonly origin: string;
  readonly host: string;
  readonly protocol: string;
};

export type EmbedConfigInput = {
  readonly scriptSrc?: string | null;
  readonly location?: EmbedLocationLike;
};

export const EMBED_PROXY_SCRIPT_PATH = `${EMBED_PROXY_PREFIX}${EMBED_SCRIPT_PATH}` as const;
const EMBED_PROXY_API_BASE = `${EMBED_PROXY_PREFIX}/api` as const;
const EMBED_PROXY_WS_PATH = `${EMBED_PROXY_PREFIX}${WS_PATH}` as const;
export const EMBED_DOCK_DEFAULT: EmbedDock = 'floating';

const globalLocation = (): EmbedLocationLike | undefined => {
  if (typeof globalThis.location === 'undefined') {
    return undefined;
  }
  const location = globalThis.location;
  if (
    typeof location.origin !== 'string' ||
    typeof location.host !== 'string' ||
    typeof location.protocol !== 'string'
  ) {
    return undefined;
  }
  return { origin: location.origin, host: location.host, protocol: location.protocol };
};

export const isLoopbackPage = (location: EmbedLocationLike): boolean => {
  try {
    return isLoopbackHost(new URL(location.origin).hostname);
  } catch {
    return false;
  }
};

const scanDocumentScripts = (): string | null => {
  if (typeof globalThis.document === 'undefined') {
    return null;
  }
  const scripts = Array.from(globalThis.document.scripts ?? []);
  for (let index = scripts.length - 1; index >= 0; index -= 1) {
    const script = scripts[index];
    const src = script?.src;
    if (typeof src !== 'string' || src.length === 0) {
      continue;
    }
    try {
      if (new URL(src).pathname.endsWith(EMBED_SCRIPT_PATH)) {
        return src;
      }
    } catch {
      // 파싱 불가 script src 는 건너뛴다.
    }
  }
  return null;
};

const resolveScriptSrc = (input: EmbedConfigInput): string | null => {
  if (typeof input.scriptSrc === 'string' && input.scriptSrc.length > 0) {
    return input.scriptSrc;
  }
  if (typeof globalThis.document !== 'undefined') {
    const current = globalThis.document.currentScript as HTMLScriptElement | null | undefined;
    if (typeof current?.src === 'string' && current.src.length > 0) {
      return current.src;
    }
  }
  return scanDocumentScripts();
};

export const resolveEmbedConfig = (input: EmbedConfigInput = {}): InspectorEmbedConfig | null => {
  const scriptSrc = resolveScriptSrc(input);
  if (scriptSrc === null) {
    return null;
  }
  const location = input.location ?? globalLocation();
  let url: URL;
  try {
    url = location === undefined ? new URL(scriptSrc) : new URL(scriptSrc, location.origin);
  } catch {
    return null;
  }

  if (url.pathname === EMBED_PROXY_SCRIPT_PATH) {
    // 프록시 모드는 same-origin 페이지에서만 성립한다(외부 호스트 경로 위장 차단).
    if (location === undefined || url.origin !== location.origin) {
      return null;
    }
    const scheme = location.protocol === 'https:' ? 'wss' : 'ws';
    return {
      authMode: EmbedAuthMode.PROXY,
      apiBase: EMBED_PROXY_API_BASE,
      wsUrl: `${scheme}://${location.host}${EMBED_PROXY_WS_PATH}`,
      defaultDock: EMBED_DOCK_DEFAULT,
    };
  }

  if (url.pathname === EMBED_SCRIPT_PATH && isLoopbackHost(url.hostname)) {
    // 배포본에 남은 script 가드: 페이지가 루프백이 아니면 bootstrap 이 403 이므로 마운트하지 않는다.
    if (location !== undefined && !isLoopbackPage(location)) {
      return null;
    }
    const scheme = url.protocol === 'https:' ? 'wss:' : 'ws:';
    return {
      authMode: EmbedAuthMode.BOOTSTRAP,
      apiBase: url.origin,
      wsUrl: `${scheme}//${url.host}${WS_PATH}`,
      defaultDock: EMBED_DOCK_DEFAULT,
    };
  }

  return null;
};
