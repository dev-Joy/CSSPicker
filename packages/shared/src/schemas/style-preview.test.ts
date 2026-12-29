import { describe, expect, it } from 'vitest';
import {
  GetStylePreviewConfigResponseSchema,
  LLM_PROVIDER_IDS,
  PostStylePreviewGenerateRequestSchema,
  PostStylePreviewGenerateResponseSchema,
  STYLE_PREVIEW_ERROR_CODES,
  StylePreviewErrorSchema,
  StylePreviewPatchSchema,
} from './style-preview.js';

const element = (overrides: Record<string, unknown> = {}) => ({
  tagName: 'div',
  width: 100,
  height: 0,
  styles: { display: 'block' },
  ...overrides,
});

const request = (
  overrides: Record<string, unknown> = {},
  contextOverrides: Record<string, unknown> = {},
) => ({
  request: '버튼 왼쪽으로 3*3 배열로 해줘',
  appliedDeclarations: [],
  context: {
    viewport: { width: 1280, height: 720 },
    self: element({ tagName: 'my-button' }),
    parent: element(),
    parentAllowed: true,
    childCount: 1,
    children: [element({ tagName: 'span', styles: {} })],
    ...contextOverrides,
  },
  ...overrides,
});

const declarations = (count: number) =>
  Array.from({ length: count }, () => ({ property: 'color', value: 'red' }));

const patch = (target: string) => ({ target, declarations: declarations(1) });

describe('PostStylePreviewGenerateRequestSchema (INT-20261224-123630 §6.2)', () => {
  it('accepts partial context styles, a missing parent and trims the request', () => {
    expect(PostStylePreviewGenerateRequestSchema.safeParse(request()).success).toBe(true);
    const parsed = PostStylePreviewGenerateRequestSchema.parse(
      request({ request: '  가운데  ' }, { parent: null, parentAllowed: false }),
    );
    expect(parsed.request).toBe('가운데');
    expect(parsed.context.parent).toBeNull();
    expect(parsed.context.self.styles).toEqual({ display: 'block' });
  });

  it.each([
    ['blank request', request({ request: '   ' })],
    ['501-character request', request({ request: 'a'.repeat(501) })],
    ['21 applied declarations', request({ appliedDeclarations: declarations(21) })],
    ['unknown top-level key', request({ url: 'http://localhost' })],
    ['unknown context key', request({}, { text: 'secret' })],
    ['unknown element key', request({}, { self: element({ className: 'secret' }) })],
    [
      'style outside the context list',
      request({}, { self: element({ styles: { color: 'red' } }) }),
    ],
    [
      '201-character style value',
      request({}, { self: element({ styles: { width: 'a'.repeat(201) } }) }),
    ],
    ['uppercase tag name', request({}, { self: element({ tagName: 'DIV' }) })],
    ['negative size', request({}, { self: element({ width: -1 }) })],
    ['zero viewport', request({}, { viewport: { width: 0, height: 1 } })],
    ['13 children', request({}, { children: Array.from({ length: 13 }, () => element()) })],
  ])('rejects %s', (_label, body) => {
    expect(PostStylePreviewGenerateRequestSchema.safeParse(body).success).toBe(false);
  });
});

describe('StylePreviewPatchSchema / PostStylePreviewGenerateResponseSchema', () => {
  it('accepts one patch per target', () => {
    const body = { patches: ['self', 'parent', 'children'].map(patch), droppedCount: 2 };
    expect(PostStylePreviewGenerateResponseSchema.parse(body)).toEqual(body);
  });

  it.each([
    ['no patches', { patches: [], droppedCount: 0 }],
    ['duplicate targets', { patches: [patch('self'), patch('self')], droppedCount: 0 }],
    ['unknown target', { patches: [patch('sibling')], droppedCount: 0 }],
    ['negative droppedCount', { patches: [patch('self')], droppedCount: -1 }],
    ['unknown key', { patches: [patch('self')], droppedCount: 0, model: 'x' }],
  ])('rejects %s', (_label, body) => {
    expect(PostStylePreviewGenerateResponseSchema.safeParse(body).success).toBe(false);
  });

  it('limits a patch to 1-20 declarations', () => {
    const accepts = (count: number) =>
      StylePreviewPatchSchema.safeParse({ target: 'self', declarations: declarations(count) })
        .success;
    expect([0, 1, 20, 21].map(accepts)).toEqual([false, true, true, false]);
  });
});

describe('style preview config and error schemas', () => {
  it('accepts every provider and the unconfigured state', () => {
    for (const provider of LLM_PROVIDER_IDS) {
      expect(
        GetStylePreviewConfigResponseSchema.safeParse({ configured: true, provider, model: 'm' })
          .success,
      ).toBe(true);
    }
    expect(
      GetStylePreviewConfigResponseSchema.safeParse({
        configured: false,
        provider: null,
        model: null,
      }).success,
    ).toBe(true);
  });

  it('rejects extra config fields so that a key cannot be returned', () => {
    expect(
      GetStylePreviewConfigResponseSchema.safeParse({
        configured: true,
        provider: 'openai',
        model: 'm',
        apiKey: 'x',
      }).success,
    ).toBe(false);
  });

  it('accepts only known error codes without extra detail', () => {
    for (const error of STYLE_PREVIEW_ERROR_CODES) {
      expect(StylePreviewErrorSchema.safeParse({ error }).success).toBe(true);
    }
    expect(StylePreviewErrorSchema.safeParse({ error: 'unauthorized' }).success).toBe(false);
    expect(
      StylePreviewErrorSchema.safeParse({ error: 'upstream-error', message: 'x' }).success,
    ).toBe(false);
  });
});
