import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import {
  createWin32CwdQuery,
  deriveRootFromCommandLine,
  listenerProcessScript,
  splitCommandLine,
} from './win32.js';

const VITE_CMD =
  '"C:\\Program Files\\nodejs\\node.exe" C:\\Users\\dev\\app\\node_modules\\vite\\bin\\vite.js --port 5173';

// T-03 실측 형태(INT-20261217-193005): pnpm dev → vite 리스너, next dev → 자식 start-server 리스너.
const PNPM_VITE_CMD =
  'node   "D:\\x\\app\\node_modules\\.bin\\\\..\\vite\\bin\\vite.js" "--port" "5173"';
const NEXT_CHILD_CMD =
  '"C:\\Program Files\\nodejs\\node.exe" D:\\x\\app\\node_modules\\.pnpm\\next@16\\node_modules\\next\\dist\\server\\lib\\start-server.js';

const listener = (record: Record<string, unknown>) =>
  mockExecFile(() =>
    JSON.stringify({ ProcessId: 12345, ExecutablePath: 'C:\\node.exe', ...record }),
  );

describe('createWin32CwdQuery (Windows native)', () => {
  it('runs powershell.exe once with fixed args and derives the root from CommandLine', async () => {
    const { execFile, calls } = listener({ Name: 'node.exe', CommandLine: VITE_CMD });
    const query = createWin32CwdQuery({ execFile });
    expect(await query(5173)).toEqual({ cwd: 'C:\\Users\\dev\\app', source: 'port-process-cwd' });
    expect(calls).toEqual([
      {
        file: 'powershell.exe',
        args: ['-NoProfile', '-NonInteractive', '-Command', listenerProcessScript(5173)],
        timeout: 5000,
      },
    ]);
    expect(listenerProcessScript(5173)).toBe(
      'Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction Stop | Select-Object -First 1 | ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" } | Select-Object ProcessId, Name, ExecutablePath, CommandLine | ConvertTo-Json -Compress',
    );
  });

  it('uses an explicit timeoutMs when given (WSL interop path keeps 2s)', async () => {
    const { execFile, calls } = listener({ Name: 'node.exe', CommandLine: VITE_CMD });
    await createWin32CwdQuery({ execFile, timeoutMs: 2000 })(5173);
    expect(calls.map((call) => call.timeout)).toEqual([2000]);
  });

  it.each([
    ['pnpm dev vite listener', PNPM_VITE_CMD],
    ['next dev child start-server listener', NEXT_CHILD_CMD],
  ])('derives D:\\x\\app from the %s CommandLine', async (_label, commandLine) => {
    const { execFile } = listener({ Name: 'node.exe', CommandLine: commandLine });
    expect(await createWin32CwdQuery({ execFile })(5173)).toEqual({
      cwd: 'D:\\x\\app',
      source: 'port-process-cwd',
    });
  });

  it('delegates wslrelay.exe listeners (returns null)', async () => {
    const { execFile } = listener({ Name: 'wslrelay.exe', CommandLine: 'wslrelay.exe --mode 2' });
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it('returns null when CommandLine has no node_modules path', async () => {
    const { execFile } = mockExecFile(() =>
      JSON.stringify([{ ProcessId: 9, Name: 'node.exe', CommandLine: 'node server.js' }]),
    );
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it.each([
    '',
    '{}',
    '{"ProcessId":0,"Name":"node.exe"}',
    '{"ProcessId":"1; Remove-Item x"}',
    'not json',
  ])('returns null for empty / invalid listener output %j', async (stdout) => {
    const { execFile } = mockExecFile(() => stdout);
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it.each(['ENOENT', 'EACCES', 'ETIMEDOUT'] as const)('returns null on %s', async (code) => {
    const { execFile } = mockExecFile(() => errnoError(code));
    expect(await createWin32CwdQuery({ execFile })(3000)).toBeNull();
  });

  it('never interpolates non-integer ports into the script', async () => {
    const { execFile, calls } = mockExecFile(() => '{}');
    const query = createWin32CwdQuery({ execFile });
    expect(await query(Number.NaN)).toBeNull();
    expect(await query(1.5)).toBeNull();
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
