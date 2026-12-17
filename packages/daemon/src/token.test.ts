import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  generatePairingToken,
  loadOrCreatePairingToken,
  pairingTokenFilePath,
  readPairingToken,
  tokensEqual,
} from './token.js';
import { createTempHome, removeTempHome } from './testing/daemon-harness.js';

describe('pairing token (§6.1.10 · AC-04)', () => {
  let home: string;
  beforeEach(async () => {
    home = await createTempHome();
  });
  afterEach(async () => {
    await removeTempHome(home);
  });

  it('generates a 32-byte hex token (64 chars)', () => {
    const token = generatePairingToken();
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(Buffer.from(token, 'hex')).toHaveLength(32);
    expect(generatePairingToken()).not.toBe(token);
  });

  it('creates pairing-token with mode 0600 and a trailing newline on first load', async () => {
    const token = await loadOrCreatePairingToken(home);
    const path = pairingTokenFilePath(home);
    expect(path.endsWith('pairing-token')).toBe(true);
    expect(readFileSync(path, 'utf8')).toBe(`${token}\n`);
    if (process.platform !== 'win32') {
      expect(statSync(path).mode & 0o777).toBe(0o600);
    }
  });

  it('reuses the persisted token across loads and only rotates when asked', async () => {
    const first = await loadOrCreatePairingToken(home);
    expect(await loadOrCreatePairingToken(home)).toBe(first);
    const rotated = await loadOrCreatePairingToken(home, { rotate: true });
    expect(rotated).not.toBe(first);
    expect(await loadOrCreatePairingToken(home)).toBe(rotated);
  });

  it('recreates an empty token file', async () => {
    const path = pairingTokenFilePath(home);
    await loadOrCreatePairingToken(home);
    writeFileSync(path, '');
    const recreated = await loadOrCreatePairingToken(home);
    expect(recreated).toMatch(/^[0-9a-f]{64}$/);
    expect(readFileSync(path, 'utf8')).toBe(`${recreated}\n`);
  });

  it('reads the token without creating or rotating the file', async () => {
    expect(readPairingToken(home)).toBeNull();
    expect(existsSync(pairingTokenFilePath(home))).toBe(false);

    const token = await loadOrCreatePairingToken(home);
    expect(readPairingToken(home)).toBe(token);
    expect(readFileSync(pairingTokenFilePath(home), 'utf8')).toBe(`${token}\n`);
  });

  it('compares tokens with length pre-check', () => {
    const token = generatePairingToken();
    expect(tokensEqual(token, token)).toBe(true);
    expect(tokensEqual(token, `${token}x`)).toBe(false);
    expect(tokensEqual(token, token.slice(1))).toBe(false);
    expect(tokensEqual(token, undefined)).toBe(false);
    expect(tokensEqual('', '')).toBe(false);
  });
});
