// INT-20261231-100534 FR-3 · AC-2 — Chrome 데스크톱 브라우저 판별 순수 유틸.

export type BrowserNavigatorLike = {
  readonly userAgent?: string;
  readonly userAgentData?: {
    readonly mobile?: boolean;
    readonly brands?: readonly { readonly brand: string }[];
  };
};

const NON_CHROME_DESKTOP_TOKENS = [
  'Edg/',
  'EdgA/',
  'OPR/',
  'Opera',
  'SamsungBrowser',
  'Vivaldi',
  'YaBrowser',
  'Firefox',
  'FxiOS',
  'CriOS',
  'Android',
  'Mobile',
] as const;

const readDefaultNavigator = (): BrowserNavigatorLike | null => {
  try {
    if (typeof globalThis === 'undefined' || !('navigator' in globalThis)) {
      return null;
    }
    return (globalThis.navigator as BrowserNavigatorLike | undefined) ?? null;
  } catch {
    return null;
  }
};

export const isChromeDesktopBrowser = (nav?: BrowserNavigatorLike | null): boolean => {
  try {
    const resolved = nav === undefined ? readDefaultNavigator() : nav;
    if (resolved === null || resolved === undefined) {
      return false;
    }

    const brands = resolved.userAgentData?.brands;
    if (Array.isArray(brands)) {
      if (resolved.userAgentData?.mobile === true) {
        return false;
      }
      return brands.some((entry) => entry.brand === 'Google Chrome');
    }

    const userAgent = resolved.userAgent;
    if (typeof userAgent !== 'string' || !userAgent.includes('Chrome/')) {
      return false;
    }

    return !NON_CHROME_DESKTOP_TOKENS.some((token) => userAgent.includes(token));
  } catch {
    return false;
  }
};
