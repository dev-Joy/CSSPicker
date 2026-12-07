import { describe, expect, it } from 'vitest';
import { CLONE_LIMITS } from './dom-clone-types';
import {
  parseAndSanitizeCloneBundle,
  sanitizeCloneNode,
  sanitizeCssDeclarations,
  sanitizeImageSrc,
  validateTargetOrigin,
} from './dom-sanitizer';

const ORIGIN = 'http://localhost:5173';

describe('validateTargetOrigin', () => {
  it('accepts a single valid http/https origin and rejects wildcards, paths, queries, and dangerous schemes', () => {
    expect(validateTargetOrigin('http://localhost:5173')).toBe('http://localhost:5173');
    expect(validateTargetOrigin('https://app.example.com')).toBe('https://app.example.com');

    expect(validateTargetOrigin('http://localhost:*')).toBeNull();
    expect(validateTargetOrigin('http://127.0.0.1:*')).toBeNull();
    expect(validateTargetOrigin('*')).toBeNull();
    expect(validateTargetOrigin('http://localhost:5173/')).toBeNull();
    expect(validateTargetOrigin('http://localhost:5173/path')).toBeNull();
    expect(validateTargetOrigin('http://localhost:5173?q=1')).toBeNull();
    expect(validateTargetOrigin('http://localhost:5173#hash')).toBeNull();
    expect(validateTargetOrigin('javascript:alert(1)')).toBeNull();
    expect(validateTargetOrigin('data:text/html,hi')).toBeNull();
    expect(validateTargetOrigin('file:///etc/passwd')).toBeNull();
    expect(validateTargetOrigin(123)).toBeNull();
  });
});

describe('sanitizeCssDeclarations', () => {
  it('strips @import, url(, expression(, behavior:, -moz-binding, </style, and control chars', () => {
    const dirty = [
      '@import url("https://evil.test/x.css")',
      'color: rgb(255, 0, 0)',
      'background-image: url(https://evil.test/bg.png)',
      'width: expression(alert(1))',
      'behavior: url(xss.htc)',
      '-moz-binding: url(xss.xml#xss)',
      'font-size: 14px</style><script>alert(1)</script>',
      'padding: 4px\u0000\u0007',
    ].join('; ');

    const clean = sanitizeCssDeclarations(dirty);
    expect(clean).toContain('color:rgb(255, 0, 0)');
    expect(clean).toContain('padding:4px');
    expect(clean).not.toContain('@import');
    expect(clean).not.toContain('url(');
    expect(clean).not.toContain('expression(');
    expect(clean).not.toContain('behavior');
    expect(clean).not.toContain('-moz-binding');
    expect(clean).not.toContain('</style');
    expect(clean).not.toContain('<script');
  });

  it('truncates excessively long style entries to MAX_STYLE_ENTRY_LEN', () => {
    const longCss = Array.from({ length: 400 }, () => 'color:rgb(1,2,3)').join(';');
    const clean = sanitizeCssDeclarations(longCss);
    expect(clean.length).toBeLessThanOrEqual(CLONE_LIMITS.MAX_STYLE_ENTRY_LEN);
  });

  it('blocks image-set(), -webkit-image-set(), and cross-fade() CSS network functions', () => {
    const dirty = [
      'color: rgb(15, 23, 42)',
      'background-image: image-set("http://localhost:5173/logout" 1x)',
      'background-image: -webkit-image-set("http://localhost:5173/x" 1x)',
      'background-image: cross-fade("http://localhost:5173/a", "http://localhost:5173/b", 50%)',
    ].join('; ');

    const clean = sanitizeCssDeclarations(dirty);
    expect(clean).toBe('color:rgb(15, 23, 42)');
    expect(clean).not.toContain('image-set');
    expect(clean).not.toContain('cross-fade');
  });

  it('blocks unclosed CSS block comments so subsequent .sN rules cannot be commented out', () => {
    const inlineUnclosed = sanitizeCssDeclarations('color: red /*');
    expect(inlineUnclosed).toBe('');
    expect(inlineUnclosed).not.toContain('/*');

    const trailingUnclosed = sanitizeCssDeclarations('color: red; /* unclosed; background: blue');
    expect(trailingUnclosed).toBe('color:red');
    expect(trailingUnclosed).not.toContain('/*');
    expect(trailingUnclosed).not.toContain('blue');

    const obfuscatedUrl = sanitizeCssDeclarations(
      'color: green; background-image: u/*x*/rl(https://evil.test/x)',
    );
    expect(obfuscatedUrl).toBe('color:green');
    expect(obfuscatedUrl).not.toContain('url(');
  });
});

describe('sanitizeImageSrc', () => {
  it('allows same-origin http/https and raster data:image base64, blocking SVG data, external origins, and other localhost ports', () => {
    expect(sanitizeImageSrc('/logo.png', ORIGIN)).toBe('http://localhost:5173/logo.png');
    expect(sanitizeImageSrc('http://localhost:5173/img/a.webp', ORIGIN)).toBe(
      'http://localhost:5173/img/a.webp',
    );
    expect(sanitizeImageSrc('data:image/png;base64,iVBORw0KGgo=', ORIGIN)).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    );

    expect(sanitizeImageSrc('data:image/svg+xml;base64,PHN2Zz4=', ORIGIN)).toBeNull();
    expect(sanitizeImageSrc('javascript:alert(1)', ORIGIN)).toBeNull();
    expect(sanitizeImageSrc('https://evil.test/pixel.png', ORIGIN)).toBeNull();
    expect(sanitizeImageSrc('http://localhost:9999/secret.png', ORIGIN)).toBeNull();
    expect(sanitizeImageSrc('http://127.0.0.1:5173/a.png', ORIGIN)).toBeNull();
  });
});

describe('sanitizeCloneNode', () => {
  it('blocks dangerous tags including script, iframe, link, picture, source, SVG foreignObject/animate/image/use', () => {
    const blockedTags = [
      'script',
      'iframe',
      'object',
      'embed',
      'base',
      'meta',
      'link',
      'style',
      'form',
      'picture',
      'source',
      'foreignObject',
      'animate',
      'set',
      'image',
      'use',
      'video',
      'audio',
      'canvas',
      'template',
    ];

    for (const tag of blockedTags) {
      const res = sanitizeCloneNode(
        { kind: 'element', tag, styleIdx: 0 },
        { targetOrigin: ORIGIN, styleTableLength: 1 },
      );
      expect(res).toBeNull();
    }
  });

  it('strips on*, data-*, srcset, srcdoc, href, xlink:href, style and enforces referrerpolicy/crossorigin on img', () => {
    const sanitized = sanitizeCloneNode(
      {
        kind: 'element',
        tag: 'div',
        styleIdx: 0,
        attrs: {
          onclick: 'alert(1)',
          'data-user-id': '42',
          style: 'background:url(https://evil.test/x)',
          href: 'javascript:alert(1)',
          'xlink:href': 'https://evil.test/svg',
          role: 'region',
        },
        children: [
          {
            kind: 'element',
            tag: 'img',
            styleIdx: 0,
            attrs: {
              src: '/avatar.png',
              srcset: 'https://evil.test/2x.png 2x',
              onerror: 'alert(1)',
              alt: 'Avatar',
            },
          },
          {
            kind: 'element',
            tag: 'img',
            styleIdx: 0,
            attrs: {
              src: 'http://localhost:9999/internal.png',
            },
          },
        ],
      },
      { targetOrigin: ORIGIN, styleTableLength: 1 },
    );

    expect(sanitized?.kind).toBe('element');
    if (sanitized?.kind === 'element') {
      expect(sanitized.attrs).toEqual({ role: 'region' });
      const img1 = sanitized.children?.[0];
      const img2 = sanitized.children?.[1];
      expect(img1?.kind).toBe('element');
      if (img1?.kind === 'element') {
        expect(img1.attrs).toEqual({
          src: 'http://localhost:5173/avatar.png',
          alt: 'Avatar',
          referrerpolicy: 'no-referrer',
          crossorigin: 'anonymous',
        });
      }
      expect(img2?.kind).toBe('element');
      if (img2?.kind === 'element') {
        expect(img2.attrs?.src).toBeUndefined();
        expect(img2.attrs?.referrerpolicy).toBe('no-referrer');
        expect(img2.attrs?.crossorigin).toBe('anonymous');
      }
    }
  });

  it('masks input/textarea/select/contenteditable values and enforces depth & node caps', () => {
    const formNode = sanitizeCloneNode(
      {
        kind: 'element',
        tag: 'div',
        styleIdx: 0,
        children: [
          {
            kind: 'element',
            tag: 'input',
            styleIdx: 0,
            attrs: { type: 'password', value: 'pw123', placeholder: 'Secret' },
          },
          {
            kind: 'element',
            tag: 'select',
            styleIdx: 0,
            children: [{ kind: 'text', text: 'Admin Role' }],
          },
          {
            kind: 'element',
            tag: 'div',
            styleIdx: 0,
            attrs: { contenteditable: 'true' },
            children: [{ kind: 'text', text: 'Private Editor Text' }],
          },
        ],
      },
      { targetOrigin: ORIGIN, styleTableLength: 1 },
    );

    const json = JSON.stringify(formNode);
    expect(json).not.toContain('pw123');
    expect(json).not.toContain('Secret');
    expect(json).not.toContain('Admin Role');
    expect(json).not.toContain('Private Editor Text');
    expect(json).not.toContain('contenteditable');
    expect(json).toContain('••••');

    // Node cap (MAX_PLANE_NODES = 120)
    const hugeChildren = Array.from({ length: 200 }, (_, idx) => ({
      kind: 'text',
      text: `item-${idx}`,
    }));
    const capped = sanitizeCloneNode(
      { kind: 'element', tag: 'div', styleIdx: 0, children: hugeChildren },
      { targetOrigin: ORIGIN, styleTableLength: 1 },
    );
    expect(capped?.kind).toBe('element');
    if (capped?.kind === 'element') {
      // 1 root + 119 children = 120 nodes total
      expect(capped.children?.length).toBe(CLONE_LIMITS.MAX_PLANE_NODES - 1);
    }
  });
});

describe('parseAndSanitizeCloneBundle', () => {
  it('validates expectedOrigin, enforces CLONE_LIMITS, never throws, and is idempotent', () => {
    expect(parseAndSanitizeCloneBundle(null)).toBeNull();
    expect(parseAndSanitizeCloneBundle({ schemaVersion: 2 })).toBeNull();

    const raw = {
      schemaVersion: 1,
      targetOrigin: ORIGIN,
      styleTable: ['color:red;background:url(https://evil.test/x)'],
      planes: [
        {
          nodeId: 'layer-1',
          width: 200,
          height: 80,
          root: {
            kind: 'element',
            tag: 'div',
            styleIdx: 0,
            attrs: { 'data-secret': '1', onclick: 'evil()' },
            children: [
              {
                kind: 'element',
                tag: 'script',
                styleIdx: 0,
                children: [{ kind: 'text', text: 'alert(1)' }],
              },
              { kind: 'text', text: 'Hello' },
            ],
          },
        },
      ],
      byteLength: 999,
      captureMs: 12,
    };

    expect(parseAndSanitizeCloneBundle(raw, 'http://localhost:3000')).toBeNull();

    const first = parseAndSanitizeCloneBundle(raw, ORIGIN);
    expect(first).not.toBeNull();
    expect(first?.styleTable[0]).toBe('color:red');
    expect(JSON.stringify(first)).not.toContain('script');
    expect(JSON.stringify(first)).not.toContain('data-secret');

    const second = parseAndSanitizeCloneBundle(first, ORIGIN);
    expect(second).toEqual(first);
  });

  it('caps planes to MAX_PLANES and styleTable to MAX_STYLE_TABLE', () => {
    const raw = {
      schemaVersion: 1,
      targetOrigin: ORIGIN,
      styleTable: Array.from({ length: CLONE_LIMITS.MAX_STYLE_TABLE + 50 }, () => 'color:red'),
      planes: Array.from({ length: CLONE_LIMITS.MAX_PLANES + 30 }, (_, i) => ({
        nodeId: `n-${i}`,
        width: 10,
        height: 10,
        skippedReason: 'transparent-wrapper',
      })),
      byteLength: 0,
      captureMs: 5,
    };

    const parsed = parseAndSanitizeCloneBundle(raw, ORIGIN);
    expect(parsed?.styleTable).toHaveLength(CLONE_LIMITS.MAX_STYLE_TABLE);
    expect(parsed?.planes).toHaveLength(CLONE_LIMITS.MAX_PLANES);
  });
});
