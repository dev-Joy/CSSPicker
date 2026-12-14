import { describe, expect, it } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
  it('joins truthy class strings with a single space', () => {
    expect(cn('rounded', 'bg-slate-900', 'text-white')).toBe('rounded bg-slate-900 text-white');
  });

  it('filters out falsy values including false, null, undefined, and empty strings', () => {
    expect(cn('a', false, null, undefined, '', 'b')).toBe('a b');
  });

  it('returns an empty string when no truthy values are provided', () => {
    expect(cn(false, null, undefined, '')).toBe('');
    expect(cn()).toBe('');
  });
});
