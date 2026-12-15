import type { SourceLocation } from '../schemas/source-location.js';

// spec §6.2-2 소스 위치 표기 — 항상 3항 `file:line:column` (1-based)

/** 포맷 입력: SourceLocation 의 file·line 필수, column 선택(미상 시 1). */
export type SourceLocationText = Pick<SourceLocation, 'file' | 'line'> &
  Partial<Pick<SourceLocation, 'column'>>;

/** 해석 결과: SourceLocation 의 file·line·column. */
export type ParsedSourceLocation = Pick<SourceLocation, 'file' | 'line' | 'column'>;

/** `file:line:column` 으로 포맷한다. column 미상 시 1. */
export const formatSourceLocation = ({ file, line, column }: SourceLocationText): string =>
  `${file}:${line}:${column ?? 1}`;

// 끝에서부터 `:line:column` 을 매칭하므로 Windows 드라이브 콜론(`C:\…`)을 오인하지 않는다.
const TRAILING_LINE_COLUMN = /^(.+):(\d+):(\d+)$/;

/** `file:line:column` 을 해석한다. 2항 표기(`file:line`)·0 이하 값은 null. */
export const parseSourceLocation = (text: string): ParsedSourceLocation | null => {
  const match = TRAILING_LINE_COLUMN.exec(text.trim());
  if (match === null) {
    return null;
  }
  const [, file, lineText, columnText] = match;
  if (file === undefined || lineText === undefined || columnText === undefined) {
    return null;
  }
  const line = Number(lineText);
  const column = Number(columnText);
  if (!Number.isSafeInteger(line) || !Number.isSafeInteger(column) || line < 1 || column < 1) {
    return null;
  }
  return { file, line, column };
};

const WINDOWS_DRIVE_RE = /^[A-Za-z]:/;
const URI_SCHEME_RE = /^[A-Za-z][A-Za-z0-9+.-]*:\/\//;

/** `data-source` 등에서 전달된 상대 소스 경로가 프로젝트 루트 탈출/절대/NUL 없이 안전한지 검사한다. */
export const isSafeRelativeSourcePath = (file: string): boolean => {
  if (file.trim().length === 0 || file.includes('\u0000')) {
    return false;
  }
  if (file.startsWith('/') || file.startsWith('\\')) {
    return false;
  }
  if (WINDOWS_DRIVE_RE.test(file) || URI_SCHEME_RE.test(file)) {
    return false;
  }
  if (file.replace(/\\/g, '/').split('/').includes('..')) {
    return false;
  }
  return true;
};
