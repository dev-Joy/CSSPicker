// spec §6.2-1 바인딩·Origin 키 정규화

const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '[::1]', '::1']);

const DEFAULT_PORTS: Readonly<Record<string, string>> = { 'http:': '80', 'https:': '443' };

/** localhost / 127.0.0.1 / [::1] 여부(대소문자 무시). */
export const isLoopbackHost = (host: string): boolean => LOOPBACK_HOSTS.has(host.toLowerCase());

/**
 * http(s) Origin/URL 을 바인딩 키로 정규화한다.
 * - 루프백(localhost·127.0.0.1·[::1]) → `http://127.0.0.1:<port>` (포트 생략 시 스킴 기본 포트)
 * - 비루프백 → 소문자 `scheme://host:port` (포트별 독립 키)
 * - 파싱 불가 또는 http(s) 이외 스킴 → null
 */
export const normalizeOriginKey = (input: string): string | null => {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  const defaultPort = DEFAULT_PORTS[url.protocol];
  if (defaultPort === undefined || url.hostname === '') {
    return null;
  }
  const port = url.port === '' ? defaultPort : url.port;
  if (isLoopbackHost(url.hostname)) {
    return `http://127.0.0.1:${port}`;
  }
  return `${url.protocol}//${url.hostname.toLowerCase()}:${port}`;
};
