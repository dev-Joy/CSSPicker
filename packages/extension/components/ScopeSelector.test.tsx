import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanupDom, render } from '../lib/testing/render';
import { ScopeSelector } from './ScopeSelector';

afterEach(() => {
  cleanupDom();
});

describe('ScopeSelector', () => {
  it('shows the 3 scope locations and disables slot when slotSelector is empty', () => {
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=""
        instanceCount={null}
      />,
    );
    expect(container.textContent).toContain('JSX 호출부');
    expect(container.textContent).toContain('컴포넌트 정의 파일');
    expect(container.textContent).toContain('slotSelector 내부 대상');

    const slot = container.querySelector('input[value="slot"]') as HTMLInputElement;
    expect(slot.disabled).toBe(true);
    const instance = container.querySelector('input[value="instance"]') as HTMLInputElement;
    expect(instance.checked).toBe(true);
  });

  it('enables slot when a slotSelector exists and reports a scope change', () => {
    const onChange = vi.fn();
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={onChange}
        slotSelector=":scope > .MuiOutlinedInput-notchedOutline"
        instanceCount={null}
      />,
    );
    const slot = container.querySelector('input[value="slot"]') as HTMLInputElement;
    expect(slot.disabled).toBe(false);
    expect(container.textContent).toContain(':scope > .MuiOutlinedInput-notchedOutline');

    const component = container.querySelector('input[value="component"]') as HTMLInputElement;
    act(() => {
      component.click();
    });
    expect(onChange).toHaveBeenCalledWith('component');
  });

  it('warns about the whole call site when instanceCount >= 2', () => {
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=""
        instanceCount={20}
      />,
    );
    expect(container.textContent).toContain('영향 인스턴스: 20개');
    expect(container.textContent).toContain('이 호출부의 모든 반복 인스턴스(20개)에 반영됩니다');
    expect(container.textContent).toContain('메모(note)');
  });

  it('marks truncated counts and stays quiet for null/1', () => {
    const truncated = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=""
        instanceCount={20}
        instanceCountTruncated
      />,
    );
    expect(truncated.container.textContent).toContain('20개 이상');
    truncated.unmount();

    const single = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=""
        instanceCount={1}
      />,
    );
    expect(single.container.querySelector('[data-instance-impact]')).toBeNull();
  });

  it('disables component/slot and explains the reason when React Fiber is missing (E-15)', () => {
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=".outline"
        instanceCount={null}
        fiberMissing
      />,
    );
    const component = container.querySelector('input[value="component"]') as HTMLInputElement;
    const slot = container.querySelector('input[value="slot"]') as HTMLInputElement;
    const instance = container.querySelector('input[value="instance"]') as HTMLInputElement;
    expect(component.disabled).toBe(true);
    expect(slot.disabled).toBe(true);
    expect(instance.disabled).toBe(false);
    expect(component.title).toContain('React Fiber');
    expect(container.textContent).toContain('Raw CSS만 사용할 수 있습니다');
  });

  it('keeps the fieldset shrinkable and wraps a long slotSelector description (FR-3)', () => {
    const longSelector = `:scope > ${'.very-long-generated-class-name'.repeat(8)}`;
    expect(longSelector.length).toBeGreaterThanOrEqual(200);
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector={longSelector}
        instanceCount={null}
      />,
    );

    const fieldset = container.querySelector('fieldset') as HTMLFieldSetElement;
    expect(fieldset.classList.contains('min-w-0')).toBe(true);
    const description = Array.from(
      container.querySelectorAll('[data-scope-option="slot"] span.block'),
    ).find((element) => element.textContent?.includes(longSelector)) as HTMLElement;
    expect(description).toBeDefined();
    expect(description.parentElement?.classList.contains('min-w-0')).toBe(true);
    expect(description.classList.contains('[overflow-wrap:anywhere]')).toBe(true);
    expect(description.classList.contains('truncate')).toBe(false);
    expect(container.textContent).toContain(longSelector);
  });
});
