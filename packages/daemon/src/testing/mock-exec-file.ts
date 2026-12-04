import type { ExecFileFn } from '../root/os-adapters/types.js';

// 테스트 전용: 모의 ExecFileFn(실제 lsof·powershell.exe·wsl.exe 미호출). 호출(file·args·timeout)을 기록한다.
export type ExecCall = {
  readonly file: string;
  readonly args: readonly string[];
  readonly timeout: number;
};

export type ExecResponder = (file: string, args: readonly string[]) => string | Error;

export const mockExecFile = (
  responder: ExecResponder,
): { readonly execFile: ExecFileFn; readonly calls: ExecCall[] } => {
  const calls: ExecCall[] = [];
  const execFile: ExecFileFn = async (file, args, options) => {
    calls.push({ file, args: [...args], timeout: options.timeout });
    const result = responder(file, args);
    if (result instanceof Error) {
      throw result;
    }
    return { stdout: result };
  };
  return { execFile, calls };
};

export const errnoError = (code: 'ENOENT' | 'EACCES' | 'ETIMEDOUT'): Error =>
  Object.assign(new Error(`mock ${code}`), {
    code,
    ...(code === 'ETIMEDOUT' ? { killed: true, signal: 'SIGTERM' } : {}),
  });
