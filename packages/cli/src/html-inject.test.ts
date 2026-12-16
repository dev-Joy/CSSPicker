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

  it('replaces a direct loopback inspector script tag with a single embed tag', () => {
    const direct =
      '<html><head><script src="http://127.0.0.1:49152/inspector.js" defer></script></head><body></body></html>';
    const result = injectEmbedScriptTag(direct);
    expect(result.match(/\/__csspicker\/inspector\.js/g)).toHaveLength(1);
    expect(result).not.toContain('127.0.0.1:49152/inspector.js');
    expect(result).toContain(EMBED_SCRIPT_TAG);
  });

  it('keeps only the embed tag when both direct and embed tags are present', () => {
    const both = `<html><head><script src="http://localhost:49152/inspector.js"></script>${EMBED_SCRIPT_TAG}</head><body></body></html>`;
    const result = injectEmbedScriptTag(both);
    expect(result.match(/\/__csspicker\/inspector\.js/g)).toHaveLength(1);
    expect(result).not.toContain('localhost:49152/inspector.js');
    expect(result).toBe(`<html><head>${EMBED_SCRIPT_TAG}</head><body></body></html>`);
  });

  it('leaves unrelated scripts unchanged', () => {
    const html =
      '<html><head><script src="http://127.0.0.1:3000/app.js"></script></head><body><script src="/other.js"></script></body></html>';
    const result = injectEmbedScriptTag(html);
    expect(result).toBe(
      `<html><head><script src="http://127.0.0.1:3000/app.js"></script>${EMBED_SCRIPT_TAG}</head><body><script src="/other.js"></script></body></html>`,
    );
  });
});
