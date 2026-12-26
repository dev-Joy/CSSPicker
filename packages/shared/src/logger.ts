import { redactSecrets } from './redact.js';

// INT-20261225-003525 — 로거 SSOT. 출력 대상(sink)과 접두어는 각 패키지가 주입한다.
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export type LogSink = (line: string) => void;
export type LogMeta = Readonly<Record<string, unknown>>;

export type SharedLogger = {
  debug(message: string, meta?: LogMeta): void;
  info(message: string, meta?: LogMeta): void;
  warn(message: string, meta?: LogMeta): void;
  error(message: string, meta?: LogMeta): void;
  /** 이후 출력에서 치환할 비밀 문자열을 등록한다. */
  addSecret(secret: string): void;
};

export type SharedLoggerOptions = {
  /** 예: `[csspicker-daemon]` */
  readonly prefix: string;
  readonly sink: LogSink;
  readonly secrets?: readonly string[];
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

export const createSharedLogger = (options: SharedLoggerOptions): SharedLogger => {
  const { prefix, sink } = options;
  const secrets = new Set<string>(options.secrets);

  const write = (level: LogLevel, message: string, meta?: LogMeta): void => {
    const suffix = meta === undefined ? '' : ` ${serializeMeta(meta)}`;
    sink(redactSecrets(`${prefix} ${level}: ${message}${suffix}`, [...secrets]));
  };

  return {
    debug: (message, meta) => write('debug', message, meta),
    info: (message, meta) => write('info', message, meta),
    warn: (message, meta) => write('warn', message, meta),
    error: (message, meta) => write('error', message, meta),
    addSecret: (secret) => {
      secrets.add(secret);
    },
  };
};
