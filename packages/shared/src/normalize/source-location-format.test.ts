import { describe, expect, it } from 'vitest';
import {
  formatSourceLocation,
  isSafeRelativeSourcePath,
  parseSourceLocation,
} from './source-location-format.js';

describe('formatSourceLocation', () => {
  it('formats file:line:column and defaults column to 1', () => {
    expect(formatSourceLocation({ file: 'src/App.tsx', line: 3, column: 7 })).toBe(
      'src/App.tsx:3:7',
    );
    expect(formatSourceLocation({ file: 'src/App.tsx', line: 3 })).toBe('src/App.tsx:3:1');
  });
});

describe('parseSourceLocation', () => {
  it('parses POSIX and Windows drive paths', () => {
    expect(parseSourceLocation('src/App.tsx:3:7')).toEqual({
      file: 'src/App.tsx',
      line: 3,
      column: 7,
    });
    expect(parseSourceLocation('C:\\work\\app\\src\\App.tsx:12:4')).toEqual({
      file: 'C:\\work\\app\\src\\App.tsx',
      line: 12,
      column: 4,
    });
    expect(parseSourceLocation('C:/work/app/src/App.tsx:1:1')).toEqual({
      file: 'C:/work/app/src/App.tsx',
      line: 1,
      column: 1,
    });
  });

  it('round-trips with formatSourceLocation', () => {
    const text = formatSourceLocation({ file: 'D:\\a\\b.tsx', line: 9, column: 2 });
    expect(parseSourceLocation(text)).toEqual({ file: 'D:\\a\\b.tsx', line: 9, column: 2 });
  });

  it('rejects two-part notation, zero values and empty file', () => {
    expect(parseSourceLocation('src/App.tsx:42')).toBeNull();
    expect(parseSourceLocation('C:\\work\\App.tsx:42')).toBeNull();
    expect(parseSourceLocation('src/App.tsx:0:1')).toBeNull();
    expect(parseSourceLocation('src/App.tsx:1:0')).toBeNull();
    expect(parseSourceLocation(':1:1')).toBeNull();
    expect(parseSourceLocation('')).toBeNull();
  });
});

describe('isSafeRelativeSourcePath', () => {
  it('accepts clean relative paths including nested directories and dots in filenames', () => {
    expect(isSafeRelativeSourcePath('src/App.tsx')).toBe(true);
    expect(isSafeRelativeSourcePath('src/components/Button.v2.tsx')).toBe(true);
    expect(isSafeRelativeSourcePath('src\\components\\Button.tsx')).toBe(true);
    expect(isSafeRelativeSourcePath('src/..hidden/Button.tsx')).toBe(true);
  });

  it('rejects empty, NUL, absolute, Windows drive, URI scheme, and parent traversal paths', () => {
    expect(isSafeRelativeSourcePath('')).toBe(false);
    expect(isSafeRelativeSourcePath('   ')).toBe(false);
    expect(isSafeRelativeSourcePath('src/App\u0000.tsx')).toBe(false);
    expect(isSafeRelativeSourcePath('/etc/passwd')).toBe(false);
    expect(isSafeRelativeSourcePath('\\windows\\system32\\cmd.exe')).toBe(false);
    expect(isSafeRelativeSourcePath('C:\\work\\App.tsx')).toBe(false);
    expect(isSafeRelativeSourcePath('c:/work/App.tsx')).toBe(false);
    expect(isSafeRelativeSourcePath('file:///etc/passwd')).toBe(false);
    expect(isSafeRelativeSourcePath('http://localhost:5173/src/App.tsx')).toBe(false);
    expect(isSafeRelativeSourcePath('../secret.ts')).toBe(false);
    expect(isSafeRelativeSourcePath('src/../../etc/passwd')).toBe(false);
    expect(isSafeRelativeSourcePath('src\\..\\secret.ts')).toBe(false);
    expect(isSafeRelativeSourcePath('..')).toBe(false);
  });
});
