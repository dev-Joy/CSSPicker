import { describe, expect, it } from 'vitest';
import { errnoError, mockExecFile } from '../../testing/mock-exec-file.js';
import { createDarwinCwdQuery } from './darwin.js';

describe('createDarwinCwdQuery (macOS lsof)', () => {
  it('runs lsof with exact argument arrays and parses -F output', async () => {
    const { execFile, calls } = mockExecFile((_file, args) =>
      args.includes('-sTCP:LISTEN') ? 'p4321\nf12\n' : 'p4321\nfcwd\nn/Users/dev/app\n',
    );
    const query = createDarwinCwdQuery({ execFile });
    expect(await query(5173)).toEqual({ cwd: '/Users/dev/app', source: 'port-process-cwd' });
    expect(calls).toEqual([
      { file: 'lsof', args: ['-nP', '-iTCP:5173', '-sTCP:LISTEN', '-Fp'], timeout: 2000 },
      { file: 'lsof', args: ['-a', '-d', 'cwd', '-Fn', '-p', '4321'], timeout: 2000 },
    ]);
  });

  it.each(['ENOENT', 'EACCES', 'ETIMEDOUT'] as const)('returns null on %s', async (code) => {
    const { execFile } = mockExecFile(() => errnoError(code));
    expect(await createDarwinCwdQuery({ execFile })(3000)).toBeNull();
  });

  it('returns null when nothing listens or cwd is not absolute', async () => {
    expect(
      await createDarwinCwdQuery({ execFile: mockExecFile(() => '').execFile })(3000),
    ).toBeNull();
    const { execFile } = mockExecFile((_f, args) =>
      args.includes('-Fp') ? 'p1\n' : 'nrelative\n',
    );
    expect(await createDarwinCwdQuery({ execFile })(3000)).toBeNull();
  });

  it('rejects invalid ports without spawning anything', async () => {
    const { execFile, calls } = mockExecFile(() => 'p1\n');
    const query = createDarwinCwdQuery({ execFile });
    for (const port of [0, -1, 65_536, 1.5, Number.NaN]) {
      expect(await query(port)).toBeNull();
    }
    expect(calls).toEqual([]);
  });
});
