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
    expect(container.textContent).toContain('이 요소만');
    expect(container.textContent).toContain('같은 컴포넌트 전부');
    expect(container.textContent).toContain('안쪽 세부 영역');
    expect(container.textContent).toContain('어디까지 바꿀까요?');
    expect(container.textContent).toContain('현재 선택한 자리');
    expect(container.textContent).toContain('원본 컴포넌트');
    expect(container.textContent).toContain('내부 요소');
    expect(container.textContent).toContain('지금 선택한 이 자리의 스타일만 바꿉니다.');
    expect(container.textContent).toContain(
      '원본 컴포넌트를 수정해 화면의 같은 요소 전체에 반영됩니다.',
    );
    expect(container.textContent).toContain(
      '선택한 요소에는 따로 지정할 안쪽 영역이 없어 사용할 수 없어요.',
    );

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
    expect(container.textContent).toContain('함께 바뀌는 요소: 20개');
    expect(container.textContent).toContain(
      '같은 자리에서 반복 표시되는 20개 요소에 모두 반영됩니다',
    );
    expect(container.textContent).toContain('메모에 의도를 적어 주세요');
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
    expect(component.title).toContain('직접 CSS 입력만 사용할 수 있어요');
    expect(container.textContent).toContain('이 자리만 따로 수정할 수 없어요');
  });

  it('keeps the disabled reason readable and distinct (INT-20261224-125449 U-3)', () => {
    const { container } = render(
      <ScopeSelector
        value="instance"
        onChange={() => undefined}
        slotSelector=""
        instanceCount={null}
      />,
    );
    const disabled = container.querySelector('[data-scope-option="slot"]');
    expect(disabled?.classList.contains('opacity-50')).toBe(false);
    expect(disabled?.querySelector('.text-amber-700')?.textContent).toBe(
      '선택한 요소에는 따로 지정할 안쪽 영역이 없어 사용할 수 없어요.',
    );
    for (const scope of ['instance', 'component']) {
      const enabled = container.querySelector(`[data-scope-option="${scope}"]`);
      expect(enabled).not.toBeNull();
      expect(enabled?.querySelector('.text-amber-700')).toBeNull();
    }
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
