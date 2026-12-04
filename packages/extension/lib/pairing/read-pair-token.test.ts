import { describe, expect, it } from 'vitest';
import { RUNTIME_MESSAGE_TYPES } from '../constants';
import { readPairToken, type PairLocation } from './read-pair-token';

// spec §6.4.3-1·2 (D-23) — `/pair` 페이지 DOM 토큰 수령. 토큰은 합성값만 사용한다.
const PAIR_LOCATION: PairLocation = {
  protocol: 'http:',
  hostname: '127.0.0.1',
  pathname: '/pair',
  port: '19520',
};

const createDoc = (elements: {
  readonly port?: string;
  readonly token?: string;
}): {
  querySelector(selector: string): {
    readonly textContent: string | null;
    readonly value?: string;
  } | null;
} => ({
  querySelector(selector) {
    if (selector === '#port') {
      return elements.port === undefined ? null : { textContent: elements.port };
    }
    if (selector === 'input#token') {
      return elements.token === undefined ? null : { textContent: null, value: elements.token };
    }
    return null;
  },
});

describe('readPairToken', () => {
  it('reads the token from the daemon /pair page', () => {
    expect(
      readPairToken(PAIR_LOCATION, createDoc({ port: '19520', token: 'synthetic-token' })),
    ).toEqual({
      type: RUNTIME_MESSAGE_TYPES.PAIR_TOKEN,
      port: 19_520,
      token: 'synthetic-token',
    });
  });

  it('works without the #port text and with surrounding whitespace', () => {
    expect(
      readPairToken(PAIR_LOCATION, createDoc({ port: '  19520\n', token: 'synthetic-token' })),
    ).toEqual({ type: RUNTIME_MESSAGE_TYPES.PAIR_TOKEN, port: 19_520, token: 'synthetic-token' });
  });

  it('rejects non-http origins', () => {
    expect(
      readPairToken(
        { ...PAIR_LOCATION, protocol: 'https:' },
        createDoc({ port: '19520', token: 'synthetic-token' }),
      ),
    ).toBeNull();
  });

  it('rejects other hosts', () => {
    for (const hostname of ['localhost', '[::1]', 'example.com', '192.168.0.2']) {
      expect(
        readPairToken(
          { ...PAIR_LOCATION, hostname },
          createDoc({ port: '19520', token: 'synthetic-token' }),
        ),
      ).toBeNull();
    }
  });

  it('rejects other paths', () => {
    for (const pathname of ['/', '/pair/', '/pairing', '/changes', '/pair/extra']) {
      expect(
        readPairToken(
          { ...PAIR_LOCATION, pathname },
          createDoc({ port: '19520', token: 'synthetic-token' }),
        ),
      ).toBeNull();
    }
  });

  it('rejects a #port text that does not match location.port', () => {
    expect(
      readPairToken(PAIR_LOCATION, createDoc({ port: '19521', token: 'synthetic-token' })),
    ).toBeNull();
    expect(
      readPairToken(PAIR_LOCATION, createDoc({ port: 'not-a-port', token: 'synthetic-token' })),
    ).toBeNull();
  });

  it('rejects invalid location ports', () => {
    for (const port of ['', '0', '65536', '19520.5', '-1', ' 19520', 'port']) {
      expect(
        readPairToken(
          { ...PAIR_LOCATION, port },
          createDoc({ port: '19520', token: 'synthetic-token' }),
        ),
      ).toBeNull();
    }
  });

  it('rejects a missing or empty token', () => {
    expect(readPairToken(PAIR_LOCATION, createDoc({ port: '19520' }))).toBeNull();
    expect(readPairToken(PAIR_LOCATION, createDoc({ port: '19520', token: '' }))).toBeNull();
  });
});
