// NFR-02 — 로그는 stderr 전용이며 등록된 비밀(토큰)은 [REDACTED]로 치환한다.
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogSink = (line: string) => void;
export type LogMeta = Readonly<Record<string, unknown>>;

export type Logger = {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  /** 이후 출력에서 치환할 비밀 문자열을 등록한다. */
  addSecret(secret: string): void;
};

export type CreateLoggerOptions = {
  readonly sink?: LogSink;
  readonly secrets?: readonly string[];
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
  const addSecret = (secret: string): void => {
    if (secret.length > 0) {
      secrets.add(secret);
    }
  };
  (options.secrets ?? []).forEach(addSecret);

  const redact = (text: string): string => {
    let result = text;
    for (const secret of secrets) {
      result = result.split(secret).join(REDACTED);
    }
    return result;
  };

  const write = (level: LogLevel, message: string, meta?: LogMeta): void => {
    const suffix = meta === undefined ? '' : ` ${serializeMeta(meta)}`;
    sink(redact(`[csspicker-daemon] ${level}: ${message}${suffix}`));
  };

  return {
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    addSecret,
  };
};
