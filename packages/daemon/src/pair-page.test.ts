import { describe, expect, it } from 'vitest';
import { renderPairPage } from './pair-page.js';

describe('renderPairPage', () => {
  it('renders a readonly token input, a copy button and security headers', () => {
    const page = renderPairPage({ port: 19521, token: 'tok_EN-123' }, 'fixed-nonce');
    expect(page.html).toContain('<input id="token" type="text" readonly value="tok_EN-123">');
    expect(page.html).toContain('<button id="copy"');
    expect(page.html).toContain('<script nonce="fixed-nonce">');
    expect(page.html).toContain('19521');
    expect(page.headers['Cache-Control']).toBe('no-store');
    expect(page.headers['X-Frame-Options']).toBe('DENY');
    expect(page.headers['Content-Security-Policy']).toContain("script-src 'nonce-fixed-nonce'");
    expect(page.headers['Content-Security-Policy']).toContain("frame-ancestors 'none'");
  });

  it('escapes HTML in values', () => {
    const page = renderPairPage({ port: 1, token: '"><script>x</script>' });
    expect(page.html).not.toContain('"><script>x</script>');
    expect(page.html).toContain('&quot;&gt;&lt;script&gt;');
  });
});
