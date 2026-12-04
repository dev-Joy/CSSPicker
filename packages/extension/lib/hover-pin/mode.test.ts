import { describe, expect, it } from 'vitest';
import { decideHoverPinMode, fallbackBadgeText, fallbackReasonFromDetach } from './mode';

describe('decideHoverPinMode', () => {
  it('keeps chrome-debugger only when it is available', () => {
    expect(decideHoverPinMode('chrome-debugger', { debugger: true })).toBe('chrome-debugger');
    expect(decideHoverPinMode('chrome-debugger', { debugger: false })).toBe('stylesheet-clone');
  });

  it('keeps the default stylesheet-clone mode untouched', () => {
    expect(decideHoverPinMode('stylesheet-clone', { debugger: false })).toBe('stylesheet-clone');
  });
});

describe('fallbackBadgeText', () => {
  it('returns Korean guidance without leaking tokens or URLs', () => {
    const texts = [
      fallbackBadgeText('attach-failed'),
      fallbackBadgeText('cdp-conflict'),
      fallbackBadgeText('selector-not-found'),
      fallbackBadgeText('debugger-detached'),
      fallbackBadgeText('unavailable'),
    ];
    for (const text of texts) {
      expect(text).toContain('스타일 복제');
      expect(text).not.toContain('token');
      expect(text).not.toContain('http');
    }
  });
});

describe('fallbackReasonFromDetach', () => {
  it('maps user cancellation and tab close to a quiet fallback (E-05)', () => {
    expect(fallbackReasonFromDetach('canceled_by_user')).toBe('debugger-detached');
    expect(fallbackReasonFromDetach('target_closed')).toBe('debugger-detached');
    expect(fallbackReasonFromDetach('replaced_with_devtools')).toBe('cdp-conflict');
    expect(fallbackReasonFromDetach('unknown')).toBe('debugger-detached');
  });
});
