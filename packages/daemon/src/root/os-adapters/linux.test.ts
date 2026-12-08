import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import { createLinuxCwdQuery, parseProcNetTcpInodes } from './linux.js';

const PROC_NET_TCP = [
  '  sl  local_address rem_address   st tx_queue rx_queue tr tm->when retrnsmt   uid  timeout inode',
  '   0: 0100007F:1435 00000000:0000 0A 00000000:00000000 00:00000000 00000000  1000        0 98765 1 0000000000000000 100 0 0 10 0',
  '   1: 0100007F:1435 0100007F:C350 01 00000000:00000000 00:00000000 00000000  1000        0 11111 1 0000000000000000 20 4 30 10 -1',
].join('\n');

const fsMock = (overrides: {
  files?: Record<string, string>;
  dirs?: Record<string, string[]>;
  links?: Record<string, string>;
}) => ({
  readFile: async (path: string) => {
    const content = overrides.files?.[path];
    if (content === undefined) {
      throw errnoError('ENOENT');
    }
    return content;
  },
  readdir: async (path: string) => {
    const entries = overrides.dirs?.[path];
    if (entries === undefined) {
      throw errnoError('EACCES');
    }
    return entries;
  },
  readlink: async (path: string) => {
    const target = overrides.links?.[path];
    if (target === undefined) {
      throw errnoError('EACCES');
    }
    return target;
  },
});

describe('createLinuxCwdQuery (Linux minimum)', () => {
  it('uses lsof first and reads /proc/<pid>/cwd', async () => {
    const { execFile, calls } = mockExecFile(() => 'p77\n');
    const query = createLinuxCwdQuery({
      execFile,
      fs: fsMock({ links: { '/proc/77/cwd': '/home/dev/app' } }),
    });
    expect(await query(5173)).toEqual({ cwd: '/home/dev/app', source: 'port-process-cwd' });
    expect(calls).toEqual([
      { file: 'lsof', args: ['-nP', '-iTCP:5173', '-sTCP:LISTEN', '-Fp'], timeout: 2000 },
    ]);
  });

  it('falls back to ss -ltnpH when lsof is missing', async () => {
    const { execFile, calls } = mockExecFile((file) =>
      file === 'lsof'
        ? errnoError('ENOENT')
        : 'LISTEN 0 511 127.0.0.1:5173 0.0.0.0:* users:(("node",pid=88,fd=20))\n',
    );
    const query = createLinuxCwdQuery({
      execFile,
      fs: fsMock({ links: { '/proc/88/cwd': '/srv/app' } }),
    });
    expect(await query(5173)).toEqual({ cwd: '/srv/app', source: 'port-process-cwd' });
    expect(calls[1]).toEqual({ file: 'ss', args: ['-ltnpH', 'sport = :5173'], timeout: 2000 });
  });

  it('falls back to /proc/net/tcp inode + /proc/*/fd scan', async () => {
    const { execFile } = mockExecFile(() => errnoError('ENOENT'));
    const query = createLinuxCwdQuery({
      execFile,
      fs: fsMock({
        files: { '/proc/net/tcp': PROC_NET_TCP },
        dirs: { '/proc': ['self', '1', '42'], '/proc/1/fd': ['0'], '/proc/42/fd': ['0', '5'] },
        links: {
          '/proc/1/fd/0': '/dev/null',
          '/proc/42/fd/0': 'pipe:[1]',
          '/proc/42/fd/5': 'socket:[98765]',
          '/proc/42/cwd': '/work/app',
        },
      }),
    });
    expect(await query(5173)).toEqual({ cwd: '/work/app', source: 'port-process-cwd' });
  });

  it('stops the fd scan when the time budget is exceeded', async () => {
    const { execFile } = mockExecFile(() => errnoError('ENOENT'));
    let clock = 0;
    const query = createLinuxCwdQuery({
      execFile,
      scanBudgetMs: 10,
      now: () => (clock += 100),
      fs: fsMock({
        files: { '/proc/net/tcp': PROC_NET_TCP },
        dirs: { '/proc': ['42'], '/proc/42/fd': ['5'] },
        links: { '/proc/42/fd/5': 'socket:[98765]', '/proc/42/cwd': '/work/app' },
      }),
    });
    expect(await query(5173)).toBeNull();
  });

  it('returns null on EACCES / timeout everywhere', async () => {
    const { execFile } = mockExecFile(() => errnoError('ETIMEDOUT'));
    const query = createLinuxCwdQuery({ execFile, fs: fsMock({}) });
    expect(await query(5173)).toBeNull();
  });
});

describe('parseProcNetTcpInodes', () => {
  it('matches LISTEN (0A) sockets on the port only', () => {
    expect(parseProcNetTcpInodes(PROC_NET_TCP, 5173)).toEqual(['98765']);
    expect(parseProcNetTcpInodes(PROC_NET_TCP, 3000)).toEqual([]);
  });
});
