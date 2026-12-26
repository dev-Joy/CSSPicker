import { describe, expect, it, vi } from 'vitest';
import {
  checkPidAlive,
  parseRuntimeFileContent,
  resolvePairingTokenFilePath,
  resolveRuntimeDirPath,
  resolveRuntimeFilePath,
} from './runtime-util.js';

describe('checkPidAlive', () => {
  it('sends signal 0 and reports alive when kill succeeds', () => {
    const kill = vi.fn();
    expect(checkPidAlive(123, kill)).toBe(true);
    expect(kill).toHaveBeenCalledExactlyOnceWith(123, 0);
  });

  it('treats EPERM as alive and other errors as dead', () => {
    const fail = (code: string) => () => {
      throw Object.assign(new Error(code), { code });
    };
    expect(checkPidAlive(123, fail('EPERM'))).toBe(true);
    expect(checkPidAlive(123, fail('ESRCH'))).toBe(false);
  });

  it('rejects invalid pids without calling kill', () => {
    const kill = vi.fn();
    for (const pid of [0, -1, 1.5, Number.NaN]) {
      expect(checkPidAlive(pid, kill)).toBe(false);
    }
    expect(kill).not.toHaveBeenCalled();
  });
});

describe('runtime paths', () => {
  it('composes paths with the injected join', () => {
    const join = (...segments: string[]): string => segments.join('|');
    expect(resolveRuntimeDirPath('/home/u', join)).toBe('/home/u|.csspicker');
    expect(resolveRuntimeFilePath('/home/u', join)).toBe('/home/u|.csspicker|runtime.json');
    expect(resolvePairingTokenFilePath('/home/u', join)).toBe('/home/u|.csspicker|pairing-token');
  });
});

describe('parseRuntimeFileContent', () => {
  it('returns validated data', () => {
    expect(parseRuntimeFileContent('{"pid":1,"port":80,"version":"1.0.0"}\n')).toEqual({
      ok: true,
      data: { pid: 1, port: 80, version: '1.0.0' },
    });
  });

  it('distinguishes invalid JSON from schema mismatch without exposing content', () => {
    expect(parseRuntimeFileContent('{secret')).toEqual({ ok: false, reason: 'invalid_json' });
    expect(parseRuntimeFileContent('{"pid":0}')).toEqual({ ok: false, reason: 'invalid_schema' });
  });
});
