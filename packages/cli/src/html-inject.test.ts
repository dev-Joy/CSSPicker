import { describe, expect, it } from 'vitest';
import { EMBED_SCRIPT_TAG, injectEmbedScriptTag } from './html-inject.js';

describe('injectEmbedScriptTag', () => {
  it('injects before </head> case-insensitively', () => {
    const html = '<html><HEAD><title>x</title></HEAD><body></body></html>';
    const result = injectEmbedScriptTag(html);
    expect(result).toBe(
      `<html><HEAD><title>x</title>${EMBED_SCRIPT_TAG}</HEAD><body></body></html>`,
    );
  });

  it('falls back to </body> and then appends', () => {
    expect(injectEmbedScriptTag('<div>x</div></BODY>')).toBe(
      `<div>x</div>${EMBED_SCRIPT_TAG}</BODY>`,
    );
    expect(injectEmbedScriptTag('<div>x</div>')).toBe(`<div>x</div>${EMBED_SCRIPT_TAG}`);
  });

  it('is idempotent when the script is already present', () => {
    const html = `<html><head>${EMBED_SCRIPT_TAG}</head></html>`;
    expect(injectEmbedScriptTag(html)).toBe(html);
    const result = injectEmbedScriptTag('<html><head></head></html>');
    expect(injectEmbedScriptTag(result)).toBe(result);
  });
});
