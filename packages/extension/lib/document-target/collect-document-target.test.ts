import { DocumentTargetSchema } from '@csspicker/shared';
import { describe, expect, it } from 'vitest';
import { collectDocumentTarget } from './collect-document-target';

describe('collectDocumentTarget (spec §6.1.11)', () => {
  it('builds a schema-valid single-html target', () => {
    document.head.innerHTML = '<style>.btn { color: red }</style>';
    document.body.innerHTML = '<button id="cta" class="btn css-abc123 btn">Go</button>';
    const target = collectDocumentTarget(document.getElementById('cta')!, document);
    expect(target).toBeDefined();
    expect(DocumentTargetSchema.safeParse(target).success).toBe(true);
    expect(target).toMatchObject({
      kind: 'single-html',
      selector: '#cta',
      selectorUnique: true,
      matchCount: 1,
      classTokens: ['btn'],
    });
    expect(target!.styleRules.map((rule) => rule.selectorText)).toEqual(['.btn']);
    expect(typeof target!.documentPath).toBe('string');
  });

  it('caps classTokens at 20 and drops tokens over 100 chars', () => {
    document.head.innerHTML = '';
    const tokens = Array.from({ length: 25 }, (_, i) => `c${i}`);
    document.body.innerHTML = `<div class="${'x'.repeat(101)} ${tokens.join(' ')}">x</div>`;
    const target = collectDocumentTarget(document.querySelector('div')!, document);
    expect(target!.classTokens).toEqual(tokens.slice(0, 20));
  });

  it('returns undefined for detached and shadow-root elements', () => {
    document.body.innerHTML = '<div id="host"></div>';
    expect(collectDocumentTarget(document.createElement('div'), document)).toBeUndefined();
    const shadow = document.getElementById('host')!.attachShadow({ mode: 'open' });
    shadow.innerHTML = '<span>in</span>';
    expect(collectDocumentTarget(shadow.querySelector('span')!, document)).toBeUndefined();
  });
});
