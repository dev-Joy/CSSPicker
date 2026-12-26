import { createSharedLogger, type LogSink, type SharedLogger } from '@csspicker/shared';

// NFR-02 — 로그는 stderr 전용이며 등록된 비밀(토큰)은 [REDACTED]로 치환한다.
export { REDACTED, type LogSink } from '@csspicker/shared';

export type Logger = SharedLogger;

export type CreateLoggerOptions = {
  readonly sink?: LogSink;
  readonly secrets?: readonly string[];
};

const stderrSink: LogSink = (line) => {
  process.stderr.write(`${line}\n`);
};

export const createLogger = (options: CreateLoggerOptions = {}): Logger =>
  createSharedLogger({
    prefix: '[csspicker-daemon]',
    sink: options.sink ?? stderrSink,
    secrets: options.secrets ?? [],
  });
