import { isLoopbackHost } from './origin-key.js';

const parseLoopbackHttpUrl = (raw: string): URL | null => {
  if (raw.length === 0 || raw.trim() !== raw) {
    return null;
  }
  const lower = raw.toLowerCase();
  if (!lower.startsWith('http://') && !lower.startsWith('https://')) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null;
  }
  if (url.username !== '' || url.password !== '') {
    return null;
  }
  if (!isLoopbackHost(url.hostname)) {
    return null;
  }
  return url;
};

/** 루프백 웹 Origin(`http(s)://localhost|127.0.0.1|[::1][:port]`) — 경로·쿼리·해시·자격증명 없음. */
export const isLoopbackWebOrigin = (origin: string): boolean => {
  const url = parseLoopbackHttpUrl(origin);
  if (url === null) {
    return false;
  }
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '') {
    return false;
  }
  const schemeEnd = origin.indexOf('://');
  const authority = origin.slice(schemeEnd + 3);
  return !/[/\\?#]/.test(authority);
};

/** 루프백 웹 페이지의 Referer(http/https + 루프백 호스트). */
export const isLoopbackReferer = (referer: string): boolean =>
  parseLoopbackHttpUrl(referer) !== null;
