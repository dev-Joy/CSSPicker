// FR-13 · NFR-02 — stdout 은 MCP 프로토콜 전용이므로 로그는 stderr 로만 쓴다.
// 등록된 비밀(토큰)은 출력 전에 [REDACTED]로 치환한다.
export type LogSink = (line: string) => void;
export type LogMeta = Readonly<Record<string, unknown>>;

export type Logger = {
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  /** 이후 출력에서 치환할 비밀 문자열을 등록한다. */
  addSecret(secret: string): void;
};

export type CreateLoggerOptions = {
  readonly sink?: LogSink;
};

export const REDACTED = '[REDACTED]';

const stderrSink: LogSink = (line) => {
  process.stderr.write(`${line}\n`);
};

const serializeMeta = (meta: LogMeta): string => {
  try {
    return JSON.stringify(meta, (_key, value: unknown) =>
      value instanceof Error ? { name: value.name, message: value.message } : value,
    );
  } catch {
    return '"[unserializable meta]"';
  }
};

export const createLogger = (options: CreateLoggerOptions = {}): Logger => {
  const sink = options.sink ?? stderrSink;
  const secrets = new Set<string>();
  const redact = (text: string): string => {
    let result = text;
    for (const secret of secrets) {
      result = result.split(secret).join(REDACTED);
    }
    return result;
  };
  const write = (level: string, message: string, meta?: LogMeta): void => {
    const suffix = meta === undefined ? '' : ` ${serializeMeta(meta)}`;
    sink(redact(`[csspicker-mcp] ${level}: ${message}${suffix}`));
  };
  return {
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    addSecret: (secret) => {
      if (secret.length > 0) {
        secrets.add(secret);
      }
    },
  };
};
