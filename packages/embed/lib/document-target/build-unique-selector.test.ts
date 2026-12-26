import { describe, expect, it } from 'vitest';
import { buildUniqueSelector } from './build-unique-selector';

const setBody = (html: string): Document => {
  document.body.innerHTML = html;
  return document;
};

describe('buildUniqueSelector (spec §6.1.11 AC-3)', () => {
  it('prefers a unique #id', () => {
    const doc = setBody('<button id="cta" class="btn">Go</button><button class="btn">No</button>');
    const result = buildUniqueSelector(doc.getElementById('cta')!, doc);
    expect(result).toEqual({ selector: '#cta', unique: true, matchCount: 1 });
  });

  it('uses a static class combination when unique, skipping hashed tokens', () => {
    const doc = setBody('<p class="lead css-abc123">a</p><p class="body">b</p>');
    const result = buildUniqueSelector(doc.querySelector('.lead')!, doc);
    expect(result).toEqual({ selector: 'p.lead', unique: true, matchCount: 1 });
  });

  it('disambiguates repeated id-less li with :nth-of-type()', () => {
    const doc = setBody('<ul class="list"><li>a</li><li>b</li><li>c</li></ul>');
    const target = doc.querySelectorAll('li')[1]!;
    const result = buildUniqueSelector(target, doc);
    expect(result.unique).toBe(true);
    expect(result.matchCount).toBe(1);
    expect(result.selector).toContain(':nth-of-type(2)');
    expect(doc.querySelector(result.selector)).toBe(target);
  });

  it('stops at a uniquely identified ancestor', () => {
    const doc = setBody('<nav id="menu"><a>x</a><a>y</a></nav><div><a>x</a><a>y</a></div>');
    const target = doc.querySelectorAll('#menu a')[1]!;
    const result = buildUniqueSelector(target, doc);
    expect(result).toEqual({ selector: '#menu > a:nth-of-type(2)', unique: true, matchCount: 1 });
  });

  it('reports non-unique result with matchCount >= 2 when maxSegments prevents uniqueness', () => {
    const subtree = '<section><div><span class="x">t</span></div></section>';
    const doc = setBody(subtree + subtree);
    const target = doc.querySelectorAll('span')[1]!;
    const result = buildUniqueSelector(target, doc, { maxSegments: 2 });
    expect(result.unique).toBe(false);
    expect(result.matchCount).toBeGreaterThanOrEqual(2);
    expect(result.selector).toBe('div > span.x');
  });

  it('skips duplicated ids and escapes special characters', () => {
    const doc = setBody(
      '<i id="dup"></i><b id="dup" class="hover:bg-red-500 w-1/2">x</b><em id="a:b.c">y</em>',
    );
    const dup = buildUniqueSelector(doc.querySelector('b')!, doc);
    expect(dup.unique).toBe(true);
    expect(dup.selector).not.toContain('#dup');
    expect(doc.querySelector(dup.selector)).toBe(doc.querySelector('b'));
    const special = buildUniqueSelector(doc.querySelector('em')!, doc);
    expect(special.unique).toBe(true);
    expect(doc.querySelector(special.selector)).toBe(doc.querySelector('em'));
  });

  it('ignores classes on request so class edits keep the selector valid (INT-20261225-011035)', () => {
    const doc = setBody(
      '<main id="app"><p class="lead">a</p><p class="body">b</p></main><p class="tail">c</p>',
    );
    const target = doc.querySelector('.lead')!;
    expect(buildUniqueSelector(target, doc, { ignoreClasses: true })).toEqual({
      selector: '#app > p:nth-of-type(1)',
      unique: true,
      matchCount: 1,
    });
    expect(buildUniqueSelector(target, doc).selector).toBe('p.lead');
  });
});
