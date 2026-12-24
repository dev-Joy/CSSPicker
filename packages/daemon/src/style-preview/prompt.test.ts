import { describe, expect, it } from 'vitest';
import { STYLE_PREVIEW_PROPERTIES } from '@csspicker/shared';
import { stylePreviewRequest } from '../testing/style-preview.js';
import { buildStylePreviewPrompt } from './prompt.js';

describe('buildStylePreviewPrompt', () => {
  it('lists every allowed property and passes the request with its context', () => {
    const request = stylePreviewRequest();
    const prompt = buildStylePreviewPrompt(request);
    expect(prompt.system).toContain(STYLE_PREVIEW_PROPERTIES.join(', '));
    expect(JSON.parse(prompt.user)).toEqual(request);
  });

  it('drops computed values that fail the safety rules before sending them out (AC-14)', () => {
    const prompt = buildStylePreviewPrompt(
      stylePreviewRequest({
        self: {
          tagName: 'button',
          width: 1,
          height: 1,
          styles: {
            display: 'grid',
            'grid-template-columns': '"MARKER" 1fr',
            width: 'url(MARKER)',
          },
        },
      }),
    );
    expect(prompt.user).not.toContain('MARKER');
    expect(prompt.user).toContain('"display":"grid"');
  });
});
