import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import {
  createWin32CwdQuery,
  deriveRootFromCommandLine,
  listeningPidScript,
  processInfoScript,
  splitCommandLine,
} from './win32.js';

const VITE_CMD =
  '"C:\\Program Files\\nodejs\\node.exe" C:\\Users\\dev\\app\\node_modules\\vite\\bin\\vite.js --port 5173';

describe('createWin32CwdQuery (Windows native)', () => {
  it('runs powershell.exe with fixed args and derives the root from CommandLine', async () => {
    const { execFile, calls } = mockExecFile((_file, args) =>
      String(args.at(-1)).startsWith('Get-NetTCPConnection')
        ? '12345\r\n'
        : JSON.stringify({
            Name: 'node.exe',
            ExecutablePath: 'C:\\node.exe',
            CommandLine: VITE_CMD,
          }),
    );
    const query = createWin32CwdQuery({ execFile });
    expect(await query(5173)).toEqual({ cwd: 'C:\\Users\\dev\\app', source: 'port-process-cwd' });
    expect(calls).toEqual([
      {
        file: 'powershell.exe',
        args: ['-NoProfile', '-NonInteractive', '-Command', listeningPidScript(5173)],
        timeout: 2000,
      },
      {
        file: 'powershell.exe',
        args: ['-NoProfile', '-NonInteractive', '-Command', processInfoScript(12345)],
        timeout: 2000,
      },
    ]);
    expect(listeningPidScript(5173)).toBe(
      'Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction Stop | Select-Object -First 1 -ExpandProperty OwningProcess',
    );
    expect(processInfoScript(12345)).toContain('-Filter "ProcessId=12345"');
  });

  it('delegates wslrelay.exe listeners (returns null)', async () => {
    const { execFile } = mockExecFile((_f, args) =>
      String(args.at(-1)).startsWith('Get-NetTCPConnection')
        ? '9\n'
        : JSON.stringify({ Name: 'wslrelay.exe', CommandLine: 'wslrelay.exe --mode 2' }),
    );
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it('returns null when CommandLine has no node_modules path', async () => {
    const { execFile } = mockExecFile((_f, args) =>
      String(args.at(-1)).startsWith('Get-NetTCPConnection')
        ? '9\n'
        : JSON.stringify([{ Name: 'node.exe', CommandLine: 'node server.js' }]),
    );
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it.each(['ENOENT', 'EACCES', 'ETIMEDOUT'] as const)('returns null on %s', async (code) => {
    const { execFile } = mockExecFile(() => errnoError(code));
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it('never interpolates non-integer port/pid into the script', async () => {
    const { execFile, calls } = mockExecFile((_f, args) =>
      String(args.at(-1)).startsWith('Get-NetTCPConnection') ? '1; Remove-Item x\n' : '{}',
    );
    const query = createWin32CwdQuery({ execFile });
    expect(await query(Number.NaN)).toBeNull();
    expect(calls).toEqual([]);
    expect(await query(3000)).toBeNull();
    expect(calls).toHaveLength(1);
  });
});

describe('command line helpers', () => {
  it('splits quoted arguments', () => {
    expect(splitCommandLine('"C:\\a b\\node.exe" x "y z"')).toEqual([
      'C:\\a b\\node.exe',
      'x',
      'y z',
    ]);
  });

  it('derives the prefix before \\node_modules\\ from the first absolute path', () => {
    expect(deriveRootFromCommandLine(VITE_CMD)).toBe('C:\\Users\\dev\\app');
    expect(
      deriveRootFromCommandLine('node "D:\\My Apps\\web\\node_modules\\next\\dist\\bin\\next" dev'),
    ).toBe('D:\\My Apps\\web');
    expect(
      deriveRootFromCommandLine('node --require=C:\\w\\app\\node_modules\\x\\r.js server.js'),
    ).toBe('C:\\w\\app');
    expect(deriveRootFromCommandLine('node node_modules\\vite\\bin\\vite.js')).toBeNull();
  });
});
