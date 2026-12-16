import { StringDecoder } from 'node:string_decoder';
import {
  RUN_LOG_CHUNK_BYTES,
  RUN_LOG_FLUSH_MS,
  RUN_LOG_MAX_BYTES,
  type RunLogEntry,
  type RunLogStreamName,
} from '@csspicker/shared';
import { REDACTED } from '../logger.js';

// INT-20261215-140846 FR-05 · NFR-01 · NFR-05 — stdout/stderr 배칭(100ms)·4KiB 분할·256KiB 상한·ANSI 제거·토큰 마스킹.

export type RunLogSink = (entry: RunLogEntry) => void;

export type LogTimers = {
  readonly setTimeout: (callback: () => void, ms: number) => unknown;
  readonly clearTimeout: (handle: unknown) => void;
};

export type RunLogStreamOptions = {
  /** 마스킹할 비밀 문자열(페어링 토큰). */
  readonly secrets: () => readonly string[];
  readonly sink: RunLogSink;
  readonly now: () => number;
  readonly timers?: LogTimers;
  readonly flushMs?: number;
  readonly chunkBytes?: number;
  readonly maxBytes?: number;
};

export type RunLogStream = {
  write(stream: RunLogStreamName, chunk: Buffer | string): void;
  /** final=true 면 디코더·이월 버퍼까지 모두 배출한다. */
  flush(final?: boolean): void;
  entries(): readonly RunLogEntry[];
  dispose(): void;
};

// CSI·OSC·단일 ESC 시퀀스.
const ANSI_PATTERN =
  // eslint-disable-next-line no-control-regex
  /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)|\u001b[@-Z\\-_]/g;

export const stripAnsi = (text: string): string => text.replace(ANSI_PATTERN, '');

export const redactSecrets = (text: string, secrets: readonly string[]): string => {
  let result = text;
  for (const secret of secrets) {
    if (secret.length > 0) {
      result = result.split(secret).join(REDACTED);
    }
  }
  return result;
};

/** text 꼬리 중 어떤 비밀값의 (완전하지 않은) 접두와 일치하는 최장 길이. */
export const partialSecretSuffixLength = (text: string, secrets: readonly string[]): number => {
  let best = 0;
  for (const secret of secrets) {
    for (let length = Math.min(secret.length - 1, text.length); length > best; length -= 1) {
      if (secret.startsWith(text.slice(text.length - length))) {
        best = length;
        break;
      }
    }
  }
  return best;
};

/** UTF-8 바이트 상한 이하로 문자열을 자른다(코드 포인트 경계 유지). */
const splitByBytes = (text: string, maxBytes: number): string[] => {
  const parts: string[] = [];
  let current = '';
  let currentBytes = 0;
  for (const char of text) {
    const bytes = Buffer.byteLength(char, 'utf8');
    if (currentBytes + bytes > maxBytes && current !== '') {
      parts.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += bytes;
  }
  if (current !== '') {
    parts.push(current);
  }
  return parts;
};

const defaultTimers: LogTimers = {
  setTimeout: (callback, ms) => setTimeout(callback, ms),
  clearTimeout: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

const STREAMS: readonly RunLogStreamName[] = ['stdout', 'stderr'];

export const createRunLogStream = (options: RunLogStreamOptions): RunLogStream => {
  const timers = options.timers ?? defaultTimers;
  const flushMs = options.flushMs ?? RUN_LOG_FLUSH_MS;
  const chunkBytes = options.chunkBytes ?? RUN_LOG_CHUNK_BYTES;
  const maxBytes = options.maxBytes ?? RUN_LOG_MAX_BYTES;
  const decoders: Record<RunLogStreamName, StringDecoder> = {
    stdout: new StringDecoder('utf8'),
    stderr: new StringDecoder('utf8'),
  };
  const pending: Record<RunLogStreamName, string> = { stdout: '', stderr: '' };
  const entries: RunLogEntry[] = [];
  let seq = 0;
  let totalBytes = 0;
  let truncated = false;
  let timer: unknown = null;
  let disposed = false;

  const emit = (entry: RunLogEntry): void => {
    entries.push(entry);
    options.sink(entry);
  };

  const push = (stream: RunLogStreamName, text: string): void => {
    for (const part of splitByBytes(text, chunkBytes)) {
      if (truncated) {
        return;
      }
      const bytes = Buffer.byteLength(part, 'utf8');
      if (totalBytes + bytes > maxBytes) {
        truncated = true;
        emit({
          seq: seq++,
          stream,
          text: '[log truncated]',
          timestamp: new Date(options.now()).toISOString(),
          truncated: true,
        });
        return;
      }
      totalBytes += bytes;
      emit({ seq: seq++, stream, text: part, timestamp: new Date(options.now()).toISOString() });
    }
  };

  const flushStream = (stream: RunLogStreamName, final: boolean): void => {
    if (final) {
      pending[stream] += decoders[stream].end();
    }
    const secrets = options.secrets().filter((secret) => secret.length > 0);
    let text = redactSecrets(stripAnsi(pending[stream]), secrets);
    let carry = '';
    if (!final) {
      // 토큰이 청크 경계에 걸리면 다음 flush 에서 마스킹되도록, 비밀값 접두와 일치하는 꼬리만 이월한다.
      const keep = partialSecretSuffixLength(text, secrets);
      if (keep > 0) {
        carry = text.slice(text.length - keep);
        text = text.slice(0, text.length - keep);
      }
    }
    pending[stream] = carry;
    if (text !== '') {
      push(stream, text);
    }
  };

  const flush = (final = false): void => {
    if (timer !== null) {
      timers.clearTimeout(timer);
      timer = null;
    }
    for (const stream of STREAMS) {
      flushStream(stream, final);
    }
  };

  return {
    write(stream, chunk) {
      if (disposed || truncated) {
        // 상한 초과 후에도 호출자는 계속 drain 하며 내용은 버린다.
        return;
      }
      pending[stream] += typeof chunk === 'string' ? chunk : decoders[stream].write(chunk);
      timer ??= timers.setTimeout(() => {
        timer = null;
        flush(false);
      }, flushMs);
    },
    flush(final = false) {
      if (!disposed) {
        flush(final);
      }
    },
    entries: () => entries,
    dispose() {
      if (timer !== null) {
        timers.clearTimeout(timer);
        timer = null;
      }
      disposed = true;
    },
  };
};
