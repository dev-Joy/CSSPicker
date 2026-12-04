import { BRIDGE_NS } from '@csspicker/shared';
import { describe, expect, it, vi } from 'vitest';
import { createNonce, isTrustedMessage, postEnvelope } from './envelope';

const NONCE = 'a'.repeat(32);

const fakeWindow = (origin = 'http://localhost:5173') => ({
  postMessage: vi.fn<(message: unknown, targetOrigin: string) => void>(),
  location: { origin },
});

describe('createNonce', () => {
  it('returns 32 hex chars (16 CSPRNG bytes) and differs per call', () => {
    const a = createNonce();
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(createNonce()).not.toBe(a);
  });
});

describe('postEnvelope', () => {
  it('posts to the same origin only (never "*")', () => {
    const win = fakeWindow();
    postEnvelope(win, 'PICK_REQUEST', NONCE, { x: 1 });
    expect(win.postMessage).toHaveBeenCalledWith(
      { ns: BRIDGE_NS, nonce: NONCE, type: 'PICK_REQUEST', payload: { x: 1 } },
      'http://localhost:5173',
    );
  });
});

describe('isTrustedMessage (E-18)', () => {
  const win = fakeWindow();
  const data = { ns: BRIDGE_NS, nonce: NONCE, type: 'PICK_RESULT', payload: null };
  const ok = { source: win, origin: win.location.origin, data };

  it('accepts matching source, origin, ns and nonce', () => {
    expect(isTrustedMessage(ok, NONCE, win)).toBe(true);
  });

  it.each([
    ['source mismatch', { ...ok, source: {} }],
    ['origin mismatch', { ...ok, origin: 'http://evil.test' }],
    ['nonce mismatch', { ...ok, data: { ...data, nonce: 'b'.repeat(32) } }],
    ['ns mismatch', { ...ok, data: { ...data, ns: 'OTHER' } }],
    ['short nonce', { ...ok, data: { ...data, nonce: 'short' } }],
    ['non-object data', { ...ok, data: 'hello' }],
  ])('discards %s', (_label, event) => {
    expect(isTrustedMessage(event, NONCE, win)).toBe(false);
  });

  it('discards everything before a nonce exists', () => {
    expect(isTrustedMessage(ok, null, win)).toBe(false);
  });
});
