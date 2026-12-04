import { describe, expect, it } from 'vitest';
import { createRouter, type Route } from './router.js';

const noop = (): void => {};
const routes: Route[] = [
  { method: 'GET', path: '/changes/pending', handler: noop },
  { method: 'DELETE', path: '/changes/:id', handler: noop },
  { method: 'GET', path: '/changes', handler: noop },
  { method: 'GET', path: '/pair', auth: 'host-only', handler: noop },
];

describe('createRouter', () => {
  const router = createRouter(routes);

  it('matches static paths and methods', () => {
    expect(router.match('GET', '/changes/pending')).toMatchObject({
      kind: 'matched',
      route: { path: '/changes/pending' },
    });
    expect(router.match('GET', '/pair')).toMatchObject({
      kind: 'matched',
      route: { auth: 'host-only' },
    });
  });

  it('captures and decodes :params', () => {
    expect(router.match('DELETE', '/changes/a%20b')).toMatchObject({
      kind: 'matched',
      params: { id: 'a b' },
    });
    expect(router.match('DELETE', '/changes/%E0%A4%A')).toEqual({ kind: 'not-found' });
  });

  it('reports method-not-allowed with the allowed methods', () => {
    expect(router.match('POST', '/changes/pending')).toEqual({
      kind: 'method-not-allowed',
      allowed: ['GET', 'DELETE'],
    });
  });

  it('reports not-found for unknown paths', () => {
    expect(router.match('GET', '/nope')).toEqual({ kind: 'not-found' });
    expect(router.match('GET', '/changes/a/b')).toEqual({ kind: 'not-found' });
  });
});
