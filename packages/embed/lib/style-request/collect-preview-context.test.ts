import {
  PostStylePreviewGenerateRequestSchema,
  STYLE_PREVIEW_PROPERTIES,
  type StylePreviewContext,
} from '@csspicker/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { collectPreviewContext } from './collect-preview-context';
import { INLINE_PREVIEW_PROPERTIES, LOCAL_ONLY_PREVIEW_PROPERTIES } from './dictionary';

const MARK = 'SECRETMARK';

const parsesAsRequest = (context: StylePreviewContext): boolean =>
  PostStylePreviewGenerateRequestSchema.safeParse({
    request: '3*3 배열',
    appliedDeclarations: [],
    context,
  }).success;

afterEach(() => {
  document.body.innerHTML = '';
});

describe('collectPreviewContext (INT-20261224-123630 FR-13)', () => {
  it('never includes text, id, class, attributes, urls or grid line names (AC-14)', () => {
    document.body.innerHTML = `
      <section id="${MARK}-p" class="${MARK}" data-x="${MARK}" title="${MARK}"
        style="display: grid; grid-template-columns: [${MARK}] 10px; background-image: url(/${MARK}.png)">
        ${MARK}
        <a id="target" class="${MARK}" href="https://example.com/${MARK}" data-y="${MARK}"
          aria-label="${MARK}" style="padding: 4px; --${MARK}: 1px">${MARK}
          <img alt="${MARK}" src="/${MARK}.png"><span class="${MARK}">${MARK}</span></a>
      </section>`;
    const context = collectPreviewContext(
      document,
      document.getElementById('target') as HTMLElement,
    );
    expect(JSON.stringify(context).toLowerCase()).not.toContain(MARK.toLowerCase());
    expect(context.self.tagName).toBe('a');
    expect(context.parent?.tagName).toBe('section');
    expect(context.parent?.styles.display).toBe('grid');
    expect(context.children.map((child) => child.tagName)).toEqual(['img', 'span']);
    expect(parsesAsRequest(context)).toBe(true);
  });

  it('flow-end 로 읽히는 정렬도 flex-end 로 보낸다', () => {
    document.body.innerHTML = '<div style="display: flex; justify-content: flow-end"></div>';
    const { styles } = collectPreviewContext(document, document.body.children[0] as Element).self;
    expect(styles['justify-content']).toBe('flex-end');
  });

  it('caps children at 12 while reporting the full count and skips own elements', () => {
    const target = document.createElement('div');
    target.append(
      document.createElement('script'),
      document.createElement('style'),
      ...Array.from({ length: 15 }, () => document.createElement('button')),
    );
    const overlay = document.createElement('div');
    overlay.setAttribute('data-cp-overlay', '');
    target.append(overlay);
    document.body.append(target);
    const context = collectPreviewContext(document, target);
    expect(context.childCount).toBe(15);
    expect(context.children).toHaveLength(12);
    expect(context.children.every((child) => child.tagName === 'button')).toBe(true);
    expect(context.parent?.tagName).toBe('body');
    expect(context.parentAllowed).toBe(false);
    expect(parsesAsRequest(context)).toBe(true);
  });

  it('handles a missing parent and unusual custom element names', () => {
    const target = document.createElement('my_widget.x');
    const context = collectPreviewContext(document, target);
    expect(context.parent).toBeNull();
    expect(context.parentAllowed).toBe(false);
    expect(context.self.tagName).toBe('custom-element');
    expect(parsesAsRequest(context)).toBe(true);
  });

  it('keeps every local parser property except the five local-only ones inside the shared LLM allowlist (AC-9)', () => {
    expect(INLINE_PREVIEW_PROPERTIES).toHaveLength(42);
    expect(
      INLINE_PREVIEW_PROPERTIES.filter((property) => !STYLE_PREVIEW_PROPERTIES.includes(property)),
    ).toEqual(LOCAL_ONLY_PREVIEW_PROPERTIES);
    expect(LOCAL_ONLY_PREVIEW_PROPERTIES).toHaveLength(5);
  });
});
