import { describe, expect, it } from 'vitest';
import { PAIRING_STORAGE_KEY } from '../constants';
import { createMemoryStorage } from '../testing/memory-storage';
import { clearPairing, loadPairing, savePairing } from './pairing-store';

describe('pairing-store', () => {
  it('saves, loads and clears { port, token }', async () => {
    const { storage, data } = createMemoryStorage();
    expect(await loadPairing(storage)).toBeNull();
    await savePairing(storage, { port: 19520, token: 'tok' });
    expect(data.get(PAIRING_STORAGE_KEY)).toEqual({ port: 19520, token: 'tok' });
    expect(await loadPairing(storage)).toEqual({ port: 19520, token: 'tok' });
    await clearPairing(storage);
    expect(await loadPairing(storage)).toBeNull();
  });

  it('rejects malformed stored values and invalid input', async () => {
    const { storage } = createMemoryStorage({ [PAIRING_STORAGE_KEY]: { port: 'x', token: '' } });
    expect(await loadPairing(storage)).toBeNull();
    await expect(savePairing(storage, { port: 0, token: 't' })).rejects.toThrow(TypeError);
  });

  it('never includes the token in validation errors', async () => {
    const { storage } = createMemoryStorage();
    await expect(savePairing(storage, { port: 70000, token: 'secret-token' })).rejects.not.toThrow(
      /secret-token/,
    );
  });
});
