import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { KeywordSegment } from './KeywordSegment';

afterEach(() => {
  cleanupDom();
});

const DISPLAY_OPTIONS = ['block', 'inline', 'inline-block', 'flex', 'grid', 'none'] as const;

describe('KeywordSegment', () => {
  it('renders an accessible group and marks the current value (AC-7)', () => {
    const onSelect = vi.fn();
    const { container } = render(
      <KeywordSegment
        property="display"
        options={DISPLAY_OPTIONS}
        value="block"
        onSelect={onSelect}
      />,
    );

    const group = container.querySelector('[role="group"]') as HTMLElement;
    expect(group).not.toBeNull();
    expect(group.getAttribute('aria-label')).toBe('display 선택지');

    const buttons = Array.from(group.querySelectorAll('button'));
    expect(buttons).toHaveLength(6);
    expect(buttons.map((button) => button.textContent)).toEqual([...DISPLAY_OPTIONS]);
    expect(buttons.every((button) => button.getAttribute('type') === 'button')).toBe(true);

    const pressed = buttons.filter((button) => button.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(pressed[0]?.textContent).toBe('block');

    act(() => buttons.find((button) => button.textContent === 'flex')?.click());
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith('flex');
  });

  it('leaves every button unpressed when the value is outside the list (E-5)', () => {
    const { container } = render(
      <KeywordSegment
        property="display"
        options={DISPLAY_OPTIONS}
        value="contents"
        onSelect={() => undefined}
      />,
    );
    expect(container.querySelectorAll('button[aria-pressed="true"]')).toHaveLength(0);
  });
});
