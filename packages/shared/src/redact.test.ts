import { describe, expect, it } from 'vitest';
import { REDACTED, redactSecrets, redactTokenShapes } from './redact.js';

describe('redactSecrets', () => {
  it('replaces every occurrence and ignores empty secrets', () => {
    expect(redactSecrets('a=tok b=tok', ['', 'tok'])).toBe('a=[REDACTED] b=[REDACTED]');
    expect(redactSecrets('plain', [''])).toBe('plain');
  });

  it('replaces longer secrets first without mutating the input', () => {
    const secrets = Object.freeze(['abc', 'abcdef']);
    expect(redactSecrets('x abcdef y abc', secrets)).toBe(`x ${REDACTED} y ${REDACTED}`);
    expect(secrets).toEqual(['abc', 'abcdef']);
  });
});

describe('redactTokenShapes', () => {
  it('replaces only 64-character hex words, case-insensitively', () => {
    expect(redactTokenShapes(`t=${'a'.repeat(64)} u=${'AF'.repeat(32)}`)).toBe(
      't=[REDACTED] u=[REDACTED]',
    );
    for (const length of [63, 65]) {
      const text = 'a'.repeat(length);
      expect(redactTokenShapes(text)).toBe(text);
    }
  });
});
