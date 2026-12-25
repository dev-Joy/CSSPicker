import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { HoverPinToggle } from './HoverPinToggle';

afterEach(() => {
  cleanupDom();
});

describe('HoverPinToggle', () => {
  it('toggles hover pin with the selected mode', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <HoverPinToggle active={false} mode="stylesheet-clone" onToggle={onToggle} />,
    );
    const button = container.querySelector(
      'button[aria-label="마우스 올림 상태 고정 토글"]',
    ) as HTMLButtonElement;

    expect(button.textContent).toBe('마우스 올림 상태 고정');
    act(() => button.click());
    expect(onToggle).toHaveBeenCalledWith(true, 'stylesheet-clone');
  });

  it('re-applies when switching to chrome-debugger while active', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <HoverPinToggle active mode="stylesheet-clone" onToggle={onToggle} />,
    );
    const select = container.querySelector(
      'select[aria-label="마우스 올림 상태 고정 방식"]',
    ) as HTMLSelectElement;

    act(() => {
      select.value = 'chrome-debugger';
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onToggle).toHaveBeenCalledWith(true, 'chrome-debugger');
  });

  it('shows the C-8 guidance, fallback badge and permission note (E-03·E-05)', () => {
    const { container } = render(
      <HoverPinToggle
        active
        mode="chrome-debugger"
        fallbackReason="cdp-conflict"
        blockedCount={2}
        onToggle={() => undefined}
      />,
    );

    expect(container.textContent).toContain(
      '마우스 올림 효과가 보이지 않으면 고급 방식을 선택하세요',
    );
    expect(container.querySelector('[data-hover-fallback="true"]')?.textContent).toContain(
      '개발자 도구와 충돌해 기본 방식으로',
    );
    expect(container.querySelector('[data-hover-blocked="true"]')?.textContent).toContain(
      '일부 마우스 올림 스타일을 적용할 수 없습니다 (2개)',
    );
    expect(container.querySelector('[data-hover-permission-note="true"]')?.textContent).toContain(
      '설치 시 부여된 권한',
    );
  });

  it('locks to stylesheet-clone and hides debugger controls when debuggerAvailable is false (FR-3)', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <HoverPinToggle
        active={false}
        mode="chrome-debugger"
        debuggerAvailable={false}
        onToggle={onToggle}
      />,
    );

    expect(container.querySelector('[data-hover-pin-cdp-unsupported="true"]')).not.toBeNull();
    expect(container.textContent).toContain('지금 실행 방식에서는 기본 방식만 사용할 수 있습니다');
    expect(container.querySelector('option[value="chrome-debugger"]')).toBeNull();
    expect(container.querySelector('[data-hover-pin-c8="true"]')).toBeNull();
    expect(container.querySelector('[data-hover-permission-note="true"]')).toBeNull();
    expect(
      container.querySelector('[data-hover-pin-mode]')?.getAttribute('data-hover-pin-mode'),
    ).toBe('stylesheet-clone');

    const button = container.querySelector(
      'button[aria-label="마우스 올림 상태 고정 토글"]',
    ) as HTMLButtonElement;
    act(() => button.click());
    expect(onToggle).toHaveBeenCalledWith(true, 'stylesheet-clone');
  });

  it('toggles off with stylesheet-clone when debuggerAvailable is false', () => {
    const onToggle = vi.fn();
    const { container } = render(
      <HoverPinToggle
        active
        mode="stylesheet-clone"
        debuggerAvailable={false}
        onToggle={onToggle}
      />,
    );
    const button = container.querySelector(
      'button[aria-label="마우스 올림 상태 고정 토글"]',
    ) as HTMLButtonElement;
    act(() => button.click());
    expect(onToggle).toHaveBeenCalledWith(false, 'stylesheet-clone');
  });
});
