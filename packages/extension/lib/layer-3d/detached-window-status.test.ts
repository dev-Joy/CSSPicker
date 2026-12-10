import { describe, expect, it } from 'vitest';
import {
  PERMISSION_EXPIRED_TEXT,
  TARGET_CLOSED_TEXT,
  TARGET_NAVIGATED_TEXT,
  TARGET_NOT_ACTIVE_TEXT,
  bannerOf,
} from './detached-window-status';

describe('bannerOf (FR-06)', () => {
  it('invalidates the snapshot when the target closes or navigates away', () => {
    expect(bannerOf('target-closed')).toEqual({ message: TARGET_CLOSED_TEXT, invalidates: true });
    expect(bannerOf('target-navigated')).toEqual({
      message: TARGET_NAVIGATED_TEXT,
      invalidates: true,
    });
    expect(bannerOf('port-disconnected')).toEqual({
      message: TARGET_NAVIGATED_TEXT,
      invalidates: true,
    });
  });

  it('keeps the view usable for inactive tabs and expired capture permission', () => {
    expect(bannerOf('target-tab-not-active')).toEqual({
      message: TARGET_NOT_ACTIVE_TEXT,
      invalidates: false,
    });
    expect(bannerOf('target-inactive')?.message).toBe(TARGET_NOT_ACTIVE_TEXT);
    expect(bannerOf('permission-expired')).toEqual({
      message: PERMISSION_EXPIRED_TEXT,
      invalidates: false,
    });
    expect(PERMISSION_EXPIRED_TEXT).toContain('배경 캡처 권한(activeTab)이 없거나 만료되었습니다');
  });

  it('returns null for non-banner states and ordinary capture errors', () => {
    expect(bannerOf('open')).toBeNull();
    expect(bannerOf('closed')).toBeNull();
    expect(bannerOf('quota')).toBeNull();
    expect(bannerOf('capture-failed')).toBeNull();
  });
});
