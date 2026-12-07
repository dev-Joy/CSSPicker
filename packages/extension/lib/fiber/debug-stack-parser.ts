import { isLibraryPath } from './user-code-heuristic';

// FR-04 — React 19+ `_debugStack`(V8 스택 문자열) 프레임 파서.
// 지원 URL: Vite(`/src/...`, `/@fs/...`), Next(`/_next/static/...`, `webpack-internal:///...`), 기타 http(s).

export type StackFrame = {
  readonly functionName: string | null;
  readonly url: string;
  readonly line: number;
  readonly column: number;
};

// `at fn (url:line:col)` — url 은 ':' 를 포함할 수 있으므로 끝의 :line:col 만 분리한다.
const FRAME_WITH_FUNCTION = /^\s*at\s+(?:async\s+)?(.+?)\s+\((.+):(\d+):(\d+)\)\s*$/;
// `at url:line:col`
const FRAME_BARE = /^\s*at\s+(?:async\s+)?(.+):(\d+):(\d+)\s*$/;

const toFrame = (
  functionName: string | null,
  url: string,
  line: string,
  column: string,
): StackFrame | null => {
  const lineNumber = Number(line);
  const columnNumber = Number(column);
  if (!Number.isInteger(lineNumber) || lineNumber < 1 || !Number.isInteger(columnNumber)) {
    return null;
  }
  return { functionName, url, line: lineNumber, column: Math.max(1, columnNumber) };
};

export const parseStack = (stack: string): StackFrame[] => {
  const frames: StackFrame[] = [];
  for (const rawLine of stack.split('\n')) {
    const withFunction = FRAME_WITH_FUNCTION.exec(rawLine);
    if (withFunction !== null) {
      const [, name, url, line, column] = withFunction;
      if (name !== undefined && url !== undefined && line !== undefined && column !== undefined) {
        const frame = toFrame(name, url, line, column);
        if (frame !== null) {
          frames.push(frame);
        }
      }
      continue;
    }
    const bare = FRAME_BARE.exec(rawLine);
    if (bare !== null) {
      const [, url, line, column] = bare;
      if (url !== undefined && line !== undefined && column !== undefined) {
        const frame = toFrame(null, url, line, column);
        if (frame !== null) {
          frames.push(frame);
        }
      }
    }
  }
  return frames;
};

/** RSC 서버 프레임(`about://`·방어적 `rsc://React/Server/...`)은 클라이언트 사용자 프레임이 아니다. */
const SERVER_FRAME_URL = /^(?:about|rsc):\/\/React\/Server\//;
/** 중첩 래퍼(`about://React/Server/rsc://React/Server/...`)까지 제거한다. */
const SERVER_FRAME_WRAPPER = /^(?:(?:about|rsc):\/\/React\/Server\/)+/;

/** RSC 서버 프레임 래퍼를 벗긴 내부 URL(라이브러리 판정용). 래퍼가 없으면 그대로. */
export const stripServerFrameWrapper = (url: string): string =>
  url.replace(SERVER_FRAME_WRAPPER, '');

/** react-dom·jsx-dev-runtime·node_modules·프레임워크 청크·RSC 서버 프레임을 제외한 첫 클라이언트 사용자 프레임. */
export const pickClientUserFrame = (frames: readonly StackFrame[]): StackFrame | null =>
  frames.find((frame) => !SERVER_FRAME_URL.test(frame.url) && !isLibraryPath(frame.url)) ?? null;

/**
 * 첫 사용자 프레임 — 클라이언트 사용자 프레임 우선(E-07), 없으면 래퍼 내부가 라이브러리가 아닌 첫 RSC 서버 프레임(FR-03).
 * 서버 프레임의 url 은 원문(`about://React/Server/...`) 그대로 반환한다(데몬 역매핑 입력).
 */
export const pickUserFrame = (frames: readonly StackFrame[]): StackFrame | null =>
  pickClientUserFrame(frames) ??
  frames.find(
    (frame) =>
      SERVER_FRAME_URL.test(frame.url) && !isLibraryPath(stripServerFrameWrapper(frame.url)),
  ) ??
  null;

/** Error 객체 또는 스택 문자열에서 스택 텍스트를 얻는다. */
export const stackTextOf = (value: unknown): string | null => {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'object' && value !== null && 'stack' in value) {
    const { stack } = value as { stack: unknown };
    return typeof stack === 'string' ? stack : null;
  }
  return null;
};
