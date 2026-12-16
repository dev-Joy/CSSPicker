import { CodeFingerprintSchema } from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { collectFingerprint, isHashedClassToken } from './collect-fingerprint';

afterEach(() => {
  document.body.innerHTML = '';
});

const el = (html: string): Element => {
  document.body.innerHTML = html;
  const first = document.body.firstElementChild;
  if (first === null) {
    throw new Error('no element');
  }
  return first;
};

describe('collectFingerprint', () => {
  it('excludes hashed classes and caps static tokens at 5', () => {
    const fp = collectFingerprint(
      el(
        '<div class="a css-1x2y3z sc-abc b _card_1a2b3_1 Card_box__x1Y2z jsx-123 c d e f">x</div>',
      ),
      'Card',
    );
    expect(fp.staticClassTokens).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(fp.ownerComponentName).toBe('Card');
    expect(fp.jsxTagHint).toBe('div');
    expect(CodeFingerprintSchema.safeParse(fp).success).toBe(true);
  });

  it('normalizes whitespace and truncates textSnippet to 40 chars', () => {
    const fp = collectFingerprint(el(`<p>  Hello\n\n   world ${'x'.repeat(80)}</p>`));
    expect(fp.textSnippet?.startsWith('Hello world x')).toBe(true);
    expect(fp.textSnippet?.length).toBeLessThanOrEqual(40);
  });

  it('excludes password/input values, textarea text and contenteditable', () => {
    expect(
      collectFingerprint(el('<input type="password" value="secret">')).textSnippet,
    ).toBeUndefined();
    const form = collectFingerprint(
      el('<label>Name <input value="typed"><textarea>draft secret</textarea></label>'),
    );
    expect(form.textSnippet).toBe('Name');
    expect(
      collectFingerprint(el('<div contenteditable="true">edit me</div>')).textSnippet,
    ).toBeUndefined();
    expect(collectFingerprint(el('<div></div>')).textSnippet).toBeUndefined();
  });

  it('recognizes hashed tokens', () => {
    expect(isHashedClassToken('css-abc123')).toBe(true);
    expect(isHashedClassToken('btn-primary')).toBe(false);
  });
});
