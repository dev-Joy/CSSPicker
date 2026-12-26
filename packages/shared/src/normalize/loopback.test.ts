import { describe, expect, it } from 'vitest';
import { isLoopbackReferer, isLoopbackWebOrigin } from './loopback.js';

describe('loopback Origin·Referer 판정', () => {
  it.each([
    'http://localhost',
    'http://localhost:3000',
    'http://127.0.0.1',
    'http://127.0.0.1:3000',
    'http://[::1]',
    'http://[::1]:3000',
    'https://localhost',
    'https://localhost:3000',
    'https://127.0.0.1',
    'https://127.0.0.1:3000',
    'https://[::1]',
    'https://[::1]:3000',
    'HTTP://LOCALHOST:3000',
  ])('둘 다 허용: %j', (value) => {
    expect(isLoopbackWebOrigin(value)).toBe(true);
    expect(isLoopbackReferer(value)).toBe(true);
  });

  it.each([
    ['빈 문자열', ''],
    ['공백', '   '],
    ['앞 공백', ' http://localhost:3000'],
    ['뒤 공백', 'http://localhost:3000 '],
    ['opaque Origin', 'null'],
    ['URL 아님', 'not a url'],
    ['file 스킴', 'file://localhost'],
    ['ws 스킴', 'ws://localhost:3000'],
    ['ftp 스킴', 'ftp://127.0.0.1'],
    ['javascript 스킴', 'javascript:alert(1)'],
    ['포트 범위 초과', 'http://localhost:99999'],
    ['깨진 IPv6', 'http://[::1'],
    ['사용자 이름', 'http://user@localhost:3000'],
    ['사용자 이름과 비밀번호', 'http://user:pass@127.0.0.1:3000'],
    ['외부 호스트', 'http://evil.example'],
    ['localhost 로 시작하는 외부 호스트', 'http://localhost.evil.example'],
    ['127.0.0.2', 'http://127.0.0.2'],
    ['0.0.0.0', 'http://0.0.0.0'],
    ['다른 IPv6', 'http://[::2]'],
  ])('둘 다 거부: %s', (_label, value) => {
    expect(isLoopbackWebOrigin(value)).toBe(false);
    expect(isLoopbackReferer(value)).toBe(false);
  });

  it.each([
    'http://localhost:3000/app',
    'http://localhost:3000?a=1',
    'http://localhost:3000#h',
    'http://localhost:3000\\a',
    'http://localhost:3000/path?q=1#top',
    'https://[::1]:5173/a/b',
  ])('Referer 로만 허용: %j', (value) => {
    expect(isLoopbackWebOrigin(value)).toBe(false);
    expect(isLoopbackReferer(value)).toBe(true);
  });

  // URL 파서가 pathname `/`, 빈 search·hash 로 정규화하므로 원문의 authority 검사만 걸러 낸다.
  it.each([
    'http://localhost:3000/',
    'http://localhost:3000?',
    'http://localhost:3000#',
    'http:///localhost',
  ])('정규화하면 Origin 과 같아지는 표기도 Referer 로만 허용: %j', (value) => {
    const url = new URL(value);
    expect([url.pathname, url.search, url.hash]).toEqual(['/', '', '']);
    expect(isLoopbackWebOrigin(value)).toBe(false);
    expect(isLoopbackReferer(value)).toBe(true);
  });
});
