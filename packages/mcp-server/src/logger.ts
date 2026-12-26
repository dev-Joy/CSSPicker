import { createSharedLogger, type LogSink, type SharedLogger } from '@csspicker/shared';

// FR-13 · NFR-02 — stdout 은 MCP 프로토콜 전용이므로 로그는 stderr 로만 쓴다.
// 등록된 비밀(토큰)은 출력 전에 [REDACTED]로 치환한다.
export { REDACTED } from '@csspicker/shared';

export type Logger = Omit<SharedLogger, 'debug'>;

export type CreateLoggerOptions = {
  readonly sink?: LogSink;
};

const stderrSink: LogSink = (line) => {
  process.stderr.write(`${line}\n`);
};

export const createLogger = (options: CreateLoggerOptions = {}): Logger =>
  createSharedLogger({ prefix: '[csspicker-mcp]', sink: options.sink ?? stderrSink });
