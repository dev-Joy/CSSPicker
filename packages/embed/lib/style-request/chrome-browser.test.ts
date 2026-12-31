import { describe, expect, it } from 'vitest';
import { isChromeDesktopBrowser, type BrowserNavigatorLike } from './chrome-browser';

describe('isChromeDesktopBrowser', () => {
  it('returns true when userAgentData reports desktop Google Chrome', () => {
    const nav: BrowserNavigatorLike = {
      userAgentData: {
        mobile: false,
        brands: [
          { brand: 'Not/A)Brand' },
          { brand: 'Chromium' },
          { brand: 'Google Chrome' },
        ],
      },
    };
    expect(isChromeDesktopBrowser(nav)).toBe(true);
  });

  it('returns false when userAgentData reports mobile or non-Chrome Chromium brands', () => {
    expect(
      isChromeDesktopBrowser({
        userAgentData: {
          mobile: true,
          brands: [{ brand: 'Google Chrome' }],
        },
      }),
    ).toBe(false);

    expect(
      isChromeDesktopBrowser({
        userAgentData: {
          mobile: false,
          brands: [{ brand: 'Chromium' }, { brand: 'Microsoft Edge' }],
        },
      }),
    ).toBe(false);

    expect(
      isChromeDesktopBrowser({
        userAgentData: {
          mobile: false,
          brands: [{ brand: 'Chromium' }, { brand: 'Opera' }],
        },
      }),
    ).toBe(false);
  });

  it('falls back to userAgent for desktop Chrome', () => {
    expect(
      isChromeDesktopBrowser({
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36',
      }),
    ).toBe(true);
  });

  it('returns false for non-Chrome desktop, mobile, and empty user agents', () => {
    const nonChromeUserAgents = [
      '',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:136.0) Gecko/20100101 Firefox/136.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Edg/138.0.0.0',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 OPR/120.0.0.0',
      'Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Mobile Safari/537.36',
      'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/138.0.0.0 Mobile/15E148 Safari/604.1',
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/138.0.0.0 Safari/537.36 Vivaldi/7.0',
    ];

    for (const userAgent of nonChromeUserAgents) {
      expect(isChromeDesktopBrowser({ userAgent })).toBe(false);
    }
    expect(isChromeDesktopBrowser(null)).toBe(false);
  });

  it('returns false safely if navigator getter throws', () => {
    const hostile = Object.defineProperty({}, 'userAgent', {
      get() {
        throw new Error('blocked');
      },
    }) as BrowserNavigatorLike;
    expect(isChromeDesktopBrowser(hostile)).toBe(false);
  });
});
