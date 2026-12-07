import { afterEach, describe, expect, it, vi } from 'vitest';
import { PAIRING_STORAGE_KEY } from '../constants';
import { createMemoryStorage } from '../testing/memory-storage';
import { hardenPairingStorage } from './pairing-storage-init';

describe('hardenPairingStorage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sets session access level to TRUSTED_CONTEXTS and removes legacy local pairing key', async () => {
    const setAccessLevel = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn().mockResolvedValue(undefined);

    await hardenPairingStorage({ setAccessLevel }, { remove });

    expect(setAccessLevel).toHaveBeenCalledTimes(1);
    expect(setAccessLevel).toHaveBeenCalledWith({ accessLevel: 'TRUSTED_CONTEXTS' });
    expect(remove).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(PAIRING_STORAGE_KEY);
  });

  it('still removes legacy local pairing key when setAccessLevel is unsupported or rejects', async () => {
    const removeWhenMissing = vi.fn().mockResolvedValue(undefined);
    await expect(hardenPairingStorage({}, { remove: removeWhenMissing })).resolves.toBeUndefined();
    expect(removeWhenMissing).toHaveBeenCalledTimes(1);
    expect(removeWhenMissing).toHaveBeenCalledWith(PAIRING_STORAGE_KEY);

    const setAccessLevel = vi.fn().mockRejectedValue(new Error('access-level-failed'));
    const removeWhenRejected = vi.fn().mockResolvedValue(undefined);
    await expect(
      hardenPairingStorage({ setAccessLevel }, { remove: removeWhenRejected }),
    ).resolves.toBeUndefined();
    expect(setAccessLevel).toHaveBeenCalledTimes(1);
    expect(removeWhenRejected).toHaveBeenCalledTimes(1);
    expect(removeWhenRejected).toHaveBeenCalledWith(PAIRING_STORAGE_KEY);
  });

  it('deletes only PAIRING_STORAGE_KEY from legacy local storage while preserving other keys', async () => {
    const setAccessLevel = vi.fn().mockResolvedValue(undefined);
    const { storage, data } = createMemoryStorage({
      [PAIRING_STORAGE_KEY]: { port: 19520, token: 'legacy-tok' },
      other: 'keep',
    });

    await hardenPairingStorage({ setAccessLevel }, storage);

    expect(data.has(PAIRING_STORAGE_KEY)).toBe(false);
    expect(data.get('other')).toBe('keep');
  });

  it('swallows localStorage.remove rejection without logging to console', async () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const setAccessLevel = vi.fn().mockResolvedValue(undefined);
    const remove = vi.fn().mockRejectedValue(new Error('local-remove-failed'));

    await expect(hardenPairingStorage({ setAccessLevel }, { remove })).resolves.toBeUndefined();

    expect(setAccessLevel).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(logSpy).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
