import { describe, expect, it } from 'vitest';
import { formatSourceLocation, parseSourceLocation } from './source-location-format.js';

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
