import { describe, expect, it } from 'vitest';
import { BRIDGE_NS } from '@csspicker/shared';
import { LOCAL_MATCHES } from './constants';

describe('@csspicker/extension skeleton', () => {
  it('declares local dev origins and resolves @csspicker/shared', () => {
    expect(LOCAL_MATCHES).toContain('http://127.0.0.1/*');
    expect(BRIDGE_NS).toBe('__CSSPICKER_MSG__');
  });
});
