import { EventEmitter } from 'node:events';
import { describe, expect, it, vi } from 'vitest';
import { openBrowser } from './open-browser.js';

const fakeSpawn = () => {
  const child = new EventEmitter() as EventEmitter & { unref: ReturnType<typeof vi.fn> };
  child.unref = vi.fn();
  const spawnFn = vi.fn(() => child);
  return { spawnFn, child };
};

describe('openBrowser', () => {
  it('uses the platform default open command and ignores errors', () => {
    const mac = fakeSpawn();
    openBrowser('http://localhost:3000/', {
      platform: 'darwin',
      spawnFn: mac.spawnFn as unknown as typeof import('node:child_process').spawn,
    });
    expect(mac.spawnFn).toHaveBeenCalledWith(
      'open',
      ['http://localhost:3000/'],
      expect.objectContaining({ stdio: 'ignore', detached: true }),
    );
    expect(mac.child.unref).toHaveBeenCalled();

    const win = fakeSpawn();
    openBrowser('http://localhost:3000/', {
      platform: 'win32',
      spawnFn: win.spawnFn as unknown as typeof import('node:child_process').spawn,
    });
    expect(win.spawnFn).toHaveBeenCalledWith(
      'cmd',
      ['/c', 'start', '', 'http://localhost:3000/'],
      expect.any(Object),
    );

    const linux = fakeSpawn();
    openBrowser('http://localhost:3000/', {
      platform: 'linux',
      spawnFn: linux.spawnFn as unknown as typeof import('node:child_process').spawn,
    });
    expect(linux.spawnFn).toHaveBeenCalledWith(
      'xdg-open',
      ['http://localhost:3000/'],
      expect.any(Object),
    );

    const throwing = vi.fn(() => {
      throw new Error('ENOENT');
    });
    expect(() =>
      openBrowser('http://localhost:3000/', {
        platform: 'linux',
        spawnFn: throwing as unknown as typeof import('node:child_process').spawn,
      }),
    ).not.toThrow();
  });
});
