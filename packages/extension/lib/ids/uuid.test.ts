import { PendingChangeBaseSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newChangeId, uuidV4 } from './uuid';

// FR-09.5·AC-08(e) — crypto.randomUUID 부재(비보안 컨텍스트)에서도 UUID v4 형식을 보장한다.

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('uuidV4', () => {
  it('uses crypto.randomUUID when available', () => {
    vi.stubGlobal('crypto', { randomUUID: () => '0f8fad5b-d9cb-469f-a165-70867728950e' });
    expect(uuidV4()).toBe('0f8fad5b-d9cb-469f-a165-70867728950e');
  });

  it('falls back to crypto.getRandomValues with v4 version/variant bits', () => {
    const getRandomValues = vi.fn((array: Uint8Array) => array.fill(0xff));
    vi.stubGlobal('crypto', { getRandomValues });
    const id = uuidV4();
    expect(getRandomValues).toHaveBeenCalledTimes(1);
    expect(id).toMatch(UUID_V4);
    expect(id).toBe('ffffffff-ffff-4fff-bfff-ffffffffffff');
  });

  it('falls back to Math.random when crypto is absent', () => {
    vi.stubGlobal('crypto', undefined);
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const id = uuidV4();
    expect(id).toMatch(UUID_V4);
    expect(id).toBe('00000000-0000-4000-8000-000000000000');
  });

  it('newChangeId passes PendingChangeBaseSchema clientChangeId without randomUUID', () => {
    vi.stubGlobal('crypto', {});
    const id = newChangeId();
    expect(id).toMatch(UUID_V4);
    expect(PendingChangeBaseSchema.shape.clientChangeId.safeParse(id).success).toBe(true);
  });
});
