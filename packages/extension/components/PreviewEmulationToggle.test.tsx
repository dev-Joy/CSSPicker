import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render, type RenderResult } from '../lib/testing/render';
import { PreviewEmulationToggle, type PreviewEmulationToggleProps } from './PreviewEmulationToggle';

let mounted: RenderResult | null = null;

afterEach(() => {
  mounted?.unmount();
  mounted = null;
  cleanupDom();
});

const renderToggle = (overrides: Partial<PreviewEmulationToggleProps> = {}): RenderResult => {
  const result = render(
    <PreviewEmulationToggle
      colorScheme={null}
      viewport="desktop"
      onSelectColorScheme={() => undefined}
      onSelectViewport={() => undefined}
      {...overrides}
    />,
  );
  mounted = result;
  return result;
};

const buttonByText = (container: HTMLElement, text: string): HTMLButtonElement => {
  const button = Array.from(container.querySelectorAll('button')).find(
    (candidate) => candidate.textContent === text,
  );
  if (!(button instanceof HTMLButtonElement)) {
    throw new Error(`button not found: ${text}`);
  }
  return button;
};

const click = (button: HTMLButtonElement): void => {
  act(() => {
    button.click();
  });
};

describe('PreviewEmulationToggle', () => {
  it('renders the two toggle groups with exact labels (AC-01)', () => {
    const result = renderToggle();

    const labels = Array.from(result.container.querySelectorAll('button')).map(
      (button) => button.textContent,
    );
    expect(labels).toEqual(['Light', 'Dark', 'Desktop', 'Mobile 390']);
    expect(
      result.container.querySelector('[role="group"][aria-label="미리보기 배경"]'),
    ).not.toBeNull();
    expect(
      result.container.querySelector('[role="group"][aria-label="미리보기 뷰포트"]'),
    ).not.toBeNull();
  });

  it('marks the active color scheme with aria-pressed', () => {
    const result = renderToggle({ colorScheme: 'dark' });

    expect(buttonByText(result.container, 'Dark').getAttribute('aria-pressed')).toBe('true');
    expect(buttonByText(result.container, 'Light').getAttribute('aria-pressed')).toBe('false');
  });

  it('clears the color scheme when the active button is clicked again', () => {
    const onSelectColorScheme = vi.fn();
    const result = renderToggle({ colorScheme: 'dark', onSelectColorScheme });

    click(buttonByText(result.container, 'Dark'));

    expect(onSelectColorScheme).toHaveBeenCalledWith(null);
  });

  it('selects the light color scheme', () => {
    const onSelectColorScheme = vi.fn();
    const result = renderToggle({ onSelectColorScheme });

    click(buttonByText(result.container, 'Light'));

    expect(onSelectColorScheme).toHaveBeenCalledWith('light');
  });

  it('selects a viewport and ignores re-clicking the active one', () => {
    const onSelectViewport = vi.fn();
    const result = renderToggle({ onSelectViewport });

    click(buttonByText(result.container, 'Mobile 390'));
    expect(onSelectViewport).toHaveBeenCalledWith('mobile-390');

    onSelectViewport.mockClear();
    click(buttonByText(result.container, 'Desktop'));
    expect(onSelectViewport).not.toHaveBeenCalled();

    const mobile = renderToggle({ viewport: 'mobile-390', onSelectViewport });
    click(buttonByText(mobile.container, 'Mobile 390'));
    expect(onSelectViewport).not.toHaveBeenCalled();
  });

  it('shows a single Korean line for a cdp conflict', () => {
    const result = renderToggle({ error: 'cdp-conflict' });

    const statuses = result.container.querySelectorAll('[role="status"]');
    expect(statuses).toHaveLength(1);
    expect(statuses[0]?.textContent).toBe('개발자 도구가 열려 있어 미리보기를 바꿀 수 없어요');
  });

  it('renders no error node without an error', () => {
    const result = renderToggle();

    expect(result.container.querySelector('[role="status"]')).toBeNull();
  });

  it('disables CDP toggles, shows the unsupported note and never calls callbacks when cdpAvailable is false (FR-3)', () => {
    const onSelectColorScheme = vi.fn();
    const onSelectViewport = vi.fn();
    const result = renderToggle({ cdpAvailable: false, onSelectColorScheme, onSelectViewport });

    expect(result.container.querySelector('[data-cdp-unsupported="true"]')).not.toBeNull();
    expect(result.container.textContent).toContain(
      'Light/Dark·Mobile 390은 Chrome 확장에서만 지원됩니다',
    );
    const buttons = Array.from(result.container.querySelectorAll('button'));
    expect(buttons.map((button) => button.textContent)).toEqual([
      'Light',
      'Dark',
      'Desktop',
      'Mobile 390',
    ]);
    for (const button of buttons) {
      expect(button.disabled).toBe(true);
      expect(button.title).toBe(
        '스크립트 삽입 모드에서는 브라우저 확장 CDP 기능을 사용할 수 없습니다',
      );
      click(button as HTMLButtonElement);
    }
    expect(onSelectColorScheme).not.toHaveBeenCalled();
    expect(onSelectViewport).not.toHaveBeenCalled();
  });
});
