import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { PairingBanner } from './PairingBanner';

afterEach(() => {
  cleanupDom();
});

describe('PairingBanner', () => {
  it('shows a waiting state without any token text', () => {
    const { container } = render(<PairingBanner autoStatus="waiting" />);
    expect(container.textContent).toContain('자동 페어링 결과를 기다리는 중입니다');
    expect(container.textContent).toContain('/pair?code=');
    expect(container.textContent).not.toContain('token');
  });

  it('shows success after automatic pairing', () => {
    const { container } = render(<PairingBanner autoStatus="success" />);
    expect(container.textContent).toContain('자동 페어링이 완료되었습니다');
    expect(container.querySelector('button')).toBeNull();
  });

  it('offers a one-time copy fallback only after failure', () => {
    const onCopyFallback = vi.fn();
    const { container } = render(
      <PairingBanner autoStatus="failed" onCopyFallback={onCopyFallback} />,
    );
    const button = container.querySelector('button') as HTMLButtonElement;
    expect(container.textContent).toContain('자동 페어링에 실패했습니다');
    expect(button.disabled).toBe(false);

    act(() => {
      button.click();
    });
    expect(onCopyFallback).toHaveBeenCalledTimes(1);
    expect(button.disabled).toBe(true);

    act(() => {
      button.click();
    });
    expect(onCopyFallback).toHaveBeenCalledTimes(1);
  });
});
